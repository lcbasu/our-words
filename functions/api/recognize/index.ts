import type { PagesFunction } from "../../../src/server/cf";
// POST a ~3 s practice clip (base64 text body). Returns a job id to poll.
// The clip is passed straight to Sign-Speak and never written anywhere here.
import { ApiError, demoAdapter, pickAdapter, type Env } from "../../../src/server/adapters";
import { errorResponse, json, limitOf, MAX_VIDEO_BASE64, takeBudget, VIDEO_TYPES } from "../../../src/server/http";

const OUT_OF_BUDGET = new Set(["insufficient_credits", "account_suspended", "daily_budget", "quota_exceeded"]);
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const mimeType = (request.headers.get("x-video-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!VIDEO_TYPES.has(mimeType)) throw new ApiError(415, "unsupported_type", "Practice clips must be MP4 or WebM video.");
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > MAX_VIDEO_BASE64) throw new ApiError(413, "too_large", "That clip was too long. Practice clips are about 3 seconds.");
    const base64 = (await request.text()).trim();
    if (!base64 || base64.length > MAX_VIDEO_BASE64 || !BASE64_RE.test(base64)) {
      throw new ApiError(400, "bad_video", "That clip didn't arrive in one piece. Try again.");
    }
    const adapter = pickAdapter(env);
    const target = safeDecode(request.headers.get("x-target") ?? "");
    const attempt = Number(request.headers.get("x-attempt") ?? "1") || 1;
    if (adapter.name === "demo") {
      const job = await adapter.startRecognition({ base64, mimeType, target, attempt });
      return json({ id: job.id, adapter: "demo" }, 202);
    }
    try {
      if (!(await takeBudget(env, "recognize", limitOf(env.RECOGNIZE_DAILY_LIMIT, 400)))) {
        throw new ApiError(503, "daily_budget", "Iris has used up today's practice budget for this demo.");
      }
      const job = await adapter.startRecognition({ base64, mimeType });
      return json({ id: job.id, adapter: "live" }, 202);
    } catch (err) {
      // Out of credits or over today's cap: keep the practice flow usable with a
      // canned sample, and say so plainly in the response the app shows.
      if (err instanceof ApiError && OUT_OF_BUDGET.has(err.code)) {
        const job = await demoAdapter().startRecognition({ base64, mimeType, target, attempt });
        return json({ id: job.id, adapter: "demo", fallback: "Iris is out of practice credits right now, so this answer is a canned sample, not a reading of your video." }, 202);
      }
      throw err;
    }
  } catch (err) {
    return errorResponse(err);
  }
};

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}
