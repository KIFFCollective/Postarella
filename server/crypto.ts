// SPDX-License-Identifier: AGPL-3.0-or-later
// Encryption for credentials the owner types into the dashboard (Bluesky app
// passwords, Mastodon tokens). Uses AES-256-GCM from the Web Crypto API, which both
// Workers and Node provide.
//
// The key is CREDENTIALS_KEY: 32 random bytes written as 64 hex characters (env.ts).
// Replacing the key makes every stored credential unreadable, so it is made once.
//
// Stored format: "v1.<iv>.<ciphertext>", both parts base64. The version prefix leaves
// room for a different format later without guessing what an old value is.

const FORMAT_VERSION = "v1";
// AES-GCM uses a 12-byte random IV. It must never repeat for the same key, which
// random values make practically certain at the volume this app stores.
const IV_BYTES = 12;

/**
 * Encrypts `plaintext`. `context` (for example the network name) is bound to the
 * ciphertext as additional data: decrypting with a different context fails, so a
 * value copied into another row cannot be read there.
 */
export async function encryptText(
  plaintext: string,
  hexKey: string,
  context: string,
): Promise<string> {
  const key = await importKey(hexKey);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(context) },
    key,
    new TextEncoder().encode(plaintext),
  );
  return [FORMAT_VERSION, toBase64(iv), toBase64(new Uint8Array(ciphertext))].join(".");
}

/** Decrypts a value made by `encryptText` with the same key and context. */
export async function decryptText(
  stored: string,
  hexKey: string,
  context: string,
): Promise<string> {
  const [version, ivPart, ciphertextPart] = stored.split(".");
  if (version !== FORMAT_VERSION || !ivPart || !ciphertextPart) {
    throw new Error("Stored credentials are not in a format this version can read.");
  }
  const key = await importKey(hexKey);
  // Web Crypto throws a generic OperationError when the key or context is wrong or
  // the data was changed. All three mean the same thing to the caller.
  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(ivPart),
      additionalData: new TextEncoder().encode(context),
    },
    key,
    fromBase64(ciphertextPart),
  );
  return new TextDecoder().decode(plaintext);
}

async function importKey(hexKey: string): Promise<CryptoKey> {
  if (!/^[0-9a-f]{64}$/.test(hexKey)) {
    throw new Error("CREDENTIALS_KEY must be 64 lowercase hex characters (32 bytes).");
  }
  return crypto.subtle.importKey("raw", hexToBytes(hexKey), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

// btoa and atob work on "binary strings" (one character per byte). They exist in
// Workers and Node, unlike the newer Uint8Array base64 methods.
function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
