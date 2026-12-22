import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ClientOptions } from "./client.js";

type Login = Pick<ClientOptions, "url" | "token">;

const directory = () =>
  join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "thisone");
const file = () => join(directory(), "login.json");

/** Keeps the machine token where only this user can read it. */
export async function saveLogin(login: Login): Promise<void> {
  await mkdir(directory(), { recursive: true, mode: 0o700 });
  // Removed first, because `mode` only applies to a new file.
  await rm(file(), { force: true });
  await writeFile(file(), `${JSON.stringify(login, null, 2)}\n`, { mode: 0o600 });
}

/** THISONE_URL and THISONE_TOKEN together replace the saved login, for example in CI. */
export async function loadLogin(): Promise<Login> {
  const { THISONE_URL: url, THISONE_TOKEN: token } = process.env;
  if (url && token) return { url, token };
  try {
    return JSON.parse(await readFile(file(), "utf8")) as Login;
  } catch {
    throw new Error("This machine is not logged in. Run: thisone login <server url>");
  }
}

/** A token must not travel unencrypted, except to this machine itself. */
export function checkServerUrl(value: string): string {
  if (!URL.canParse(value)) throw new Error(`This is not a URL: ${value}`);
  const { protocol, hostname, origin } = new URL(value);
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  if (protocol !== "https:" && !(protocol === "http:" && isLocal)) {
    throw new Error("The server URL has to start with https://");
  }
  return origin;
}
