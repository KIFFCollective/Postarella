// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { MAX_MEDIA_BYTES, sniffImageType } from "../server/media-types.ts";
import { checkPublicUrl, fetchPublicImage, USER_AGENT } from "../server/safe-fetch.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function image(
  bytes: Uint8Array<ArrayBuffer>,
  type = "image/png",
  headers: Record<string, string> = {},
) {
  return new Response(bytes, { status: 200, headers: { "Content-Type": type, ...headers } });
}

function redirect(location: string, status = 302) {
  return new Response(null, { status, headers: { Location: location } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sniffImageType", () => {
  it("recognises JPEG, PNG, GIF and WebP from their first bytes", () => {
    const text = (value: string) => new TextEncoder().encode(value);
    expect(sniffImageType(JPEG)).toBe("image/jpeg");
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(text("GIF89a......"))).toBe("image/gif");
    expect(sniffImageType(text("RIFF\0\0\0\0WEBP"))).toBe("image/webp");
  });

  it("refuses anything else, including SVG and HTML", () => {
    const text = (value: string) => new TextEncoder().encode(value);
    expect(sniffImageType(text("<svg xmlns="))).toBeNull();
    expect(sniffImageType(text("<!doctype html>"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("checkPublicUrl", () => {
  it("accepts a plain https URL, including an explicit port 443", () => {
    expect(checkPublicUrl("https://example.org/a.png").hostname).toBe("example.org");
    expect(checkPublicUrl("https://cdn.example.org:443/a.png").port).toBe("");
  });

  it.each([
    ["http://example.org/a.png", "Only https"],
    ["ftp://example.org/a.png", "Only https"],
    ["https://example.org:8443/a.png", "port"],
    ["https://user:pass@example.org/a.png", "user name"],
    ["https://127.0.0.1/a.png", "IP address"],
    ["https://2130706433/a.png", "IP address"],
    ["https://0x7f.1/a.png", "IP address"],
    ["https://[::1]/a.png", "IP address"],
    ["https://169.254.169.254/latest", "IP address"],
    ["https://localhost/a.png", "not a public"],
    ["https://api.localhost/a.png", "not a public"],
    ["https://printer.local/a.png", "not a public"],
    ["https://metadata.google.internal/a.png", "not a public"],
    ["https://router.home.arpa/a.png", "not a public"],
    ["https://intranet/a.png", "not a public"],
    ["https://localhost./a.png", "not a public"],
    ["not a url", "not a valid URL"],
  ])("refuses %s", (url, message) => {
    expect(() => checkPublicUrl(url)).toThrow(message);
  });
});

describe("fetchPublicImage", () => {
  it("returns the bytes and type of a matching image", async () => {
    const fetchMock = stubFetch(image(PNG));
    const result = await fetchPublicImage("https://example.org/a.png");
    expect(result.mime).toBe("image/png");
    expect(result.data).toEqual(PNG);
    // Redirects are never followed automatically.
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ redirect: "manual" });
  });

  it("sends a descriptive User-Agent and accepts only the allowed image types", async () => {
    const fetchMock = stubFetch(image(PNG));
    await fetchPublicImage("https://example.org/a.png");
    const headers = fetchMock.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe(USER_AGENT);
    expect(USER_AGENT).toMatch(
      /^Postarella\/\S+ \(\+https:\/\/github\.com\/KIFFCollective\/Postarella\)$/,
    );
    expect(headers.Accept).toBe("image/jpeg, image/png, image/gif, image/webp");
  });

  it("follows a relative redirect and checks the new address", async () => {
    const fetchMock = stubFetch(redirect("/b.jpg"), image(JPEG, "image/jpeg; charset=binary"));
    const result = await fetchPublicImage("https://example.org/a");
    expect(result.mime).toBe("image/jpeg");
    expect((fetchMock.mock.calls[1]![0] as URL).href).toBe("https://example.org/b.jpg");
  });

  it("refuses a redirect to a private address before requesting it", async () => {
    const fetchMock = stubFetch(redirect("https://127.0.0.1/secret"));
    await expect(fetchPublicImage("https://example.org/a")).rejects.toThrow("IP address");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses a redirect to http", async () => {
    stubFetch(redirect("http://example.org/a.png", 301));
    await expect(fetchPublicImage("https://example.org/a")).rejects.toThrow("Only https");
  });

  it("stops after 3 redirects", async () => {
    const fetchMock = stubFetch(
      redirect("https://example.org/1"),
      redirect("https://example.org/2"),
      redirect("https://example.org/3"),
      redirect("https://example.org/4"),
    );
    await expect(fetchPublicImage("https://example.org/0")).rejects.toThrow("more than 3");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  // Cloudflare refuses private destinations with ordinary responses (1003, 1016).
  it.each([403, 530, 404, 206])("reports a %i answer as a failure", async (status) => {
    stubFetch(
      new Response("error code: 1016", { status, headers: { "Content-Type": "image/png" } }),
    );
    await expect(fetchPublicImage("https://example.org/a.png")).rejects.toThrow(
      `answered ${status}`,
    );
  });

  it("never includes the remote server's text in the error", async () => {
    stubFetch(new Response("secret internal page", { status: 500 }));
    await expect(fetchPublicImage("https://example.org/a.png")).rejects.not.toThrow("secret");
  });

  it("refuses a type outside the allowlist, such as SVG", async () => {
    stubFetch(image(new TextEncoder().encode("<svg></svg>"), "image/svg+xml"));
    await expect(fetchPublicImage("https://example.org/a.svg")).rejects.toThrow("not a JPEG");
  });

  it("refuses bytes that do not match the declared type", async () => {
    stubFetch(image(new TextEncoder().encode("<html><script>"), "image/png"));
    await expect(fetchPublicImage("https://example.org/a.png")).rejects.toThrow("do not match");
  });

  it("refuses a declared Content-Length over the cap without reading the body", async () => {
    stubFetch(image(PNG, "image/png", { "Content-Length": String(MAX_MEDIA_BYTES + 1) }));
    await expect(fetchPublicImage("https://example.org/a.png")).rejects.toThrow(
      "larger than 20 MB",
    );
  });

  it("stops reading a body that passes the cap while streaming", async () => {
    let pulls = 0;
    const chunk = new Uint8Array(1024 * 1024);
    chunk.set(PNG);
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++;
        controller.enqueue(chunk);
      },
    });
    stubFetch(new Response(body, { status: 200, headers: { "Content-Type": "image/png" } }));
    await expect(fetchPublicImage("https://example.org/a.png")).rejects.toThrow(
      "larger than 20 MB",
    );
    expect(pulls).toBeLessThan(25);
  });

  it("reports a timeout in plain words", async () => {
    // Stands in for a server that never answers: fetch rejects once the signal aborts.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init?: RequestInit) => {
        init?.signal?.throwIfAborted();
        return new Response();
      }),
    );
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    try {
      await expect(fetchPublicImage("https://example.org/a.png")).rejects.toThrow(
        "longer than 15 seconds",
      );
    } finally {
      timeout.mockRestore();
    }
  });

  it("reports a network error without its details", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED 10.0.0.1")));
    await expect(fetchPublicImage("https://example.org/a.png")).rejects.toThrow(
      "could not be downloaded",
    );
  });
});
