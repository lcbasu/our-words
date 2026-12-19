import type { KVNamespace } from "./cf";

// Two ways to answer the app's questions: the live Sign-Speak API, or a clearly
// labelled demo that returns canned answers. The live one switches on by itself
// as soon as the SIGN_SPEAK_API_KEY secret exists.

export interface Env {
  SIGN_SPEAK_API_KEY?: string;
  SIGN_SPEAK_BASE?: string;
  CACHE?: KVNamespace;
  RECOGNITION_MODEL?: string;
  AVATAR_MODEL?: string;
  AVATAR_ID?: string;
  RECOGNIZE_DAILY_LIMIT?: string;
  AVATAR_DAILY_LIMIT?: string;
}

export type JobStatus = "pending" | "done" | "failed";

export interface RecognitionResult {
  status: JobStatus;
  text?: string | null;
  confidence?: number | null;
  error?: string;
}

export interface AvatarResult {
  status: JobStatus | "unavailable";
  videoUrl?: string;
  error?: string;
}

export interface RecognitionInput {
  /** Base64 video, no data: prefix. */
  base64: string;
  mimeType: string;
  /** Used only by the demo adapter, to produce a plausible canned answer. */
  target?: string;
  attempt?: number;
}

export interface Adapter {
  name: "live" | "demo";
  startRecognition(input: RecognitionInput): Promise<{ id: string }>;
  getRecognition(id: string): Promise<RecognitionResult>;
  startAvatar(word: string): Promise<{ id: string } | { unavailable: true }>;
  getAvatar(id: string): Promise<AvatarResult>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const DEFAULTS = {
  base: "https://api.sign-speak.com/v1",
  recognitionModel: "iris.5.glance",
  avatarModel: "slg.3.md",
  avatarId: "v2-subject-2",
  /** Paper colour, so the avatar sits on the page instead of in a box. */
  avatarBackground: "#F3EFE6",
};

export function pickAdapter(env: Env, fetcher: typeof fetch = fetch): Adapter {
  const key = env.SIGN_SPEAK_API_KEY?.trim();
  return key ? liveAdapter(env, key, fetcher) : demoAdapter();
}

// ---- live ---------------------------------------------------------------

/** Turns Sign-Speak error codes into words a parent can act on. */
export function friendlyError(status: number, code: string | undefined): ApiError {
  const c = code ?? "unknown";
  if (status === 402 || c === "insufficient_credits" || c === "account_suspended")
    return new ApiError(503, c, "Iris has used up tonight's practice budget. The family book still works; try Iris again tomorrow.");
  if (status === 429)
    return new ApiError(429, c, "Iris is busy right now. Give it a minute and try again.");
  if (status === 413) return new ApiError(413, c, "That clip was too long. Practice clips are about 3 seconds.");
  if (status === 422 || c === "unsupported_media")
    return new ApiError(422, c, "Iris couldn't open that video. Try again, or try another browser.");
  if (status === 401 || status === 403)
    return new ApiError(503, c, "Iris isn't connected properly. The family book still works.");
  return new ApiError(502, c, "Iris didn't answer that time. Try again in a moment.");
}

async function readError(res: Response): Promise<ApiError> {
  let code: string | undefined;
  try {
    const body = (await res.json()) as { error?: { code?: string } };
    code = body.error?.code;
  } catch {
    /* not JSON */
  }
  return friendlyError(res.status, code);
}

const ID_RE = /^[A-Za-z0-9_-]{3,80}$/;

export function liveAdapter(env: Env, key: string, fetcher: typeof fetch = fetch): Adapter {
  const base = env.SIGN_SPEAK_BASE || DEFAULTS.base;
  const auth = { Authorization: `Bearer ${key}` };

  async function call(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    const res = await fetcher(`${base}${path}`, { ...init, headers: { ...auth, ...(init.headers ?? {}) } });
    if (!res.ok) throw await readError(res);
    return (await res.json()) as Record<string, unknown>;
  }

  return {
    name: "live",

    async startRecognition({ base64, mimeType }) {
      // The JSON is built as a string so a ~1 MB clip costs almost no CPU:
      // base64 needs no escaping, and the caller has already checked its alphabet.
      const model = JSON.stringify(env.RECOGNITION_MODEL || DEFAULTS.recognitionModel);
      const body = `{"model":${model},"input":{"data":"${base64}","mime_type":${JSON.stringify(mimeType)}}}`;
      const job = await call("/sign/translations", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body,
      });
      return { id: String(job.id) };
    },

    async getRecognition(id) {
      if (!ID_RE.test(id)) throw new ApiError(400, "invalid_id", "That practice attempt wasn't found.");
      const job = await call(`/sign/translations/${encodeURIComponent(id)}`);
      return mapRecognition(job);
    },

    async startAvatar(word) {
      const job = await call("/sign/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Same word, same key: two families asking at once share one paid render.
          // Dated, so a render that failed can be retried tomorrow.
          "Idempotency-Key": `our-words-avatar-v1-${word.replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}`,
        },
        body: JSON.stringify({
          model: env.AVATAR_MODEL || DEFAULTS.avatarModel,
          input: { text: word },
          avatar: env.AVATAR_ID || DEFAULTS.avatarId,
          background: "solid",
          background_color: DEFAULTS.avatarBackground,
        }),
      });
      return { id: String(job.id) };
    },

    async getAvatar(id) {
      if (!ID_RE.test(id)) throw new ApiError(400, "invalid_id", "Unknown avatar job.");
      const job = await call(`/sign/generations/${encodeURIComponent(id)}`);
      const status = String(job.status);
      if (status === "completed") {
        const output = job.output as { url?: string } | null;
        if (!output?.url) return { status: "failed", error: "no_output" };
        return { status: "done", videoUrl: output.url };
      }
      if (status === "failed" || status === "canceled") {
        return { status: "failed", error: (job.error as { code?: string } | null)?.code ?? status };
      }
      return { status: "pending" };
    },
  };
}

export function mapRecognition(job: Record<string, unknown>): RecognitionResult {
  const status = String(job.status);
  if (status === "completed") {
    return { status: "done", text: (job.text as string | null) ?? "", confidence: (job.confidence as number | null) ?? null };
  }
  if (status === "failed" || status === "canceled") {
    const code = (job.error as { code?: string } | null)?.code ?? status;
    return { status: "failed", error: code };
  }
  return { status: "pending" };
}

// ---- demo ---------------------------------------------------------------

/**
 * Canned first readings for a few words, so the demo shows both kinds of
 * feedback. A second attempt always reads as the target. Nothing is analysed.
 */
export const DEMO_FIRST_TRY: Record<string, string> = {
  milk: "more",
  sleep: "tired",
};

export function demoAdapter(): Adapter {
  return {
    name: "demo",

    async startRecognition({ target = "", attempt = 1 }) {
      // The video is ignored and discarded. The id carries the canned answer's inputs.
      return { id: `demo_${Math.max(1, Math.min(9, attempt))}_${encodeURIComponent(target.slice(0, 60))}` };
    },

    async getRecognition(id) {
      const m = /^demo_(\d)_(.*)$/.exec(id);
      if (!m) throw new ApiError(400, "invalid_id", "That practice attempt wasn't found.");
      const attempt = Number(m[1]);
      const target = decodeURIComponent(m[2]).replace(/[?!.]/g, "").trim().toLowerCase();
      const first = DEMO_FIRST_TRY[target];
      const text = attempt === 1 && first ? first : target;
      return { status: "done", text, confidence: null };
    },

    async startAvatar() {
      return { unavailable: true };
    },

    async getAvatar() {
      return { status: "unavailable" };
    },
  };
}
