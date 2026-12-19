import { ApiError, type Env } from "./adapters";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) return json({ error: { code: err.code, message: err.message } }, err.status);
  console.error("unexpected error", err);
  return json({ error: { code: "internal", message: "Something went wrong on our side. Try again." } }, 500);
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * An approximate daily budget per kind of paid call, so a public demo link
 * can't drain the API credit. KV is eventually consistent, so this can drift
 * by a few calls under bursts; it is a guard rail, not an invoice.
 */
export async function takeBudget(env: Env, kind: "recognize" | "avatar", limit: number): Promise<boolean> {
  if (!env.CACHE) return true;
  const key = `budget:${kind}:${utcDay()}`;
  const used = Number((await env.CACHE.get(key)) ?? "0");
  if (used >= limit) return false;
  await env.CACHE.put(key, String(used + 1), { expirationTtl: 60 * 60 * 48 });
  return true;
}

export async function budgetUsed(env: Env, kind: "recognize" | "avatar"): Promise<number> {
  if (!env.CACHE) return 0;
  return Number((await env.CACHE.get(`budget:${kind}:${utcDay()}`)) ?? "0");
}

export function limitOf(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** "Bath time?" -> "bath time". Only letters, digits, spaces, apostrophes and hyphens survive. */
export function avatarKey(word: string): string | null {
  const key = word
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[?!.,]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return /^[a-z0-9' -]{1,40}$/.test(key) ? key : null;
}

export const MAX_VIDEO_BASE64 = 8 * 1024 * 1024;
export const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
