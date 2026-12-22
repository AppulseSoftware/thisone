/** What a token is for. The prefix makes a leaked one easy to recognize. */
const PREFIXES = {
  machine: "thom_",
  session: "thos_",
  invite: "thoi_",
  login: "thol_",
} as const;
export type TokenKind = keyof typeof PREFIXES;

/** 256 random bits, so guessing is hopeless and a plain hash is safe to store. */
export function createToken(kind: TokenKind): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const text = btoa(String.fromCharCode(...bytes));
  return PREFIXES[kind] + text.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function hash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
