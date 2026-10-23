import type { SessionUser } from "./identity-jwt";

/** UI-only fallback. Never use this helper to authorize AI or other server work. */
export function localDevelopmentUser(development: boolean, requestUrl: string): SessionUser | null {
  if (!development) return null;
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return null;
  return { userId: "local-development", displayName: "Usuário local", email: null };
}