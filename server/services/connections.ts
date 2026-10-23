// Network connections (Bluesky, Mastodon, X, YouTube).
//
// M0 has no networks yet, so the list is always empty. M1 reads real rows.

export type Network = "bluesky" | "mastodon" | "x" | "youtube";

export interface Connection {
  network: Network;
  label: string;
  healthy: boolean;
}

export async function listConnections(): Promise<Connection[]> {
  return [];
}
