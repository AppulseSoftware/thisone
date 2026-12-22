import type { Role } from "@appulse/thisone-protocol";
import { remembered } from "../storage.js";

export interface Session {
  token: string;
  name: string;
  role: Role;
  /** The server runs on this machine, as part of a dev server. */
  isLocal: boolean;
}

/** Opens the session of this browser, or a new one with `invite`. Null when there is neither. */
export async function openSession(project: string, invite: string | null): Promise<Session | null> {
  const local = document.querySelector<HTMLMetaElement>('meta[name="thisone-session"]')?.content;
  if (local) return readSession(local, true);
  const stored = remembered("localStorage", `session:${project}`);
  if (invite) {
    const response = await fetch("/v1/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invite }),
    });
    const answer = (await response.json()) as { token?: string; error?: string };
    if (answer.token) {
      stored.set(answer.token);
      return readSession(answer.token);
    }
    // Opening the same link again is fine for someone who already has a session.
    const existing = await openSession(project, null);
    if (existing) return existing;
    throw new Error(answer.error ?? "This invite does not work");
  }

  const token = stored.get();
  if (!token) return null;
  const session = await readSession(token);
  if (!session) stored.set(null);
  return session;
}

/** Null when the session has ended. */
async function readSession(token: string, isLocal = false): Promise<Session | null> {
  const response = await fetch("/v1/me", { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("The Thisone server does not answer");
  return { token, isLocal, ...((await response.json()) as Pick<Session, "name" | "role">) };
}
