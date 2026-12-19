// The browser's side of the three server routes.

export interface Status {
  adapter: "live" | "demo";
  label: string;
  recognitionModel: string | null;
  avatarModel: string | null;
  storesVideo: boolean;
}

export class FriendlyError extends Error {}

async function errorFrom(res: Response): Promise<FriendlyError> {
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body.error?.message) return new FriendlyError(body.error.message);
  } catch {
    /* not JSON */
  }
  return new FriendlyError("Iris didn't answer that time. Try again in a moment.");
}

export async function getStatus(): Promise<Status> {
  const res = await fetch("/api/status");
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Reading {
  text: string;
  adapter: "live" | "demo";
  /** Set when live Iris was unavailable and a labelled canned answer was used. */
  fallback?: string;
}

/** Sends one practice clip and waits for Iris's reading. */
export async function recognize(blob: Blob, target: string, attempt: number, signal?: AbortSignal): Promise<Reading> {
  const base64 = await blobToBase64(blob);
  const res = await fetch("/api/recognize", {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
      "x-video-type": blob.type || "video/webm",
      // Read only by the demo adapter, to pick its canned answer.
      "x-target": encodeURIComponent(target).slice(0, 120),
      "x-attempt": String(attempt),
    },
    body: base64,
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  const { id, adapter, fallback } = (await res.json()) as { id: string; adapter: "live" | "demo"; fallback?: string };

  const started = Date.now();
  let wait = 500;
  while (Date.now() - started < 45_000) {
    signal?.throwIfAborted();
    const poll = await fetch(`/api/recognize/${encodeURIComponent(id)}`, { signal });
    if (!poll.ok) throw await errorFrom(poll);
    const result = (await poll.json()) as { status: string; text?: string | null; error?: string };
    if (result.status === "done") return { text: result.text ?? "", adapter, fallback };
    if (result.status === "failed") {
      if (result.error === "unsupported_media")
        throw new FriendlyError("Iris can't read this browser's video format yet. Practise in Chrome, Edge or Safari.");
      throw new FriendlyError("Iris couldn't read that clip. Try once more.");
    }
    await sleep(wait);
    wait = Math.min(1500, wait + 250);
  }
  throw new FriendlyError("Iris is taking too long tonight. Try again in a minute.");
}

export type AvatarVideo = { kind: "video"; url: string } | { kind: "unavailable"; reason: string };

/** Fetches (and, the first time anyone asks, renders) the avatar video for a word. */
export async function avatarVideo(word: string, signal?: AbortSignal): Promise<AvatarVideo> {
  const started = Date.now();
  while (Date.now() - started < 120_000) {
    signal?.throwIfAborted();
    const res = await fetch(`/api/avatar?word=${encodeURIComponent(word)}`, { signal });
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("video/")) return { kind: "video", url: URL.createObjectURL(await res.blob()) };
    if (res.status === 202) {
      await sleep(2500);
      continue;
    }
    if (res.ok) {
      const body = (await res.json()) as { reason?: string };
      return { kind: "unavailable", reason: body.reason ?? "unavailable" };
    }
    throw await errorFrom(res);
  }
  throw new FriendlyError("The avatar is still getting ready. Open this word again in a minute.");
}
