import type { PagesFunction } from "../../../src/server/cf";
// GET /api/avatar?word=milk
// Returns the avatar MP4 for a word, rendering it once and caching it in KV so
// Sign-Speak credits are spent once per word, for every family.
// 202 means "rendering, ask again in a moment". 200 JSON {status:"unavailable"} in demo mode.
import { ApiError, pickAdapter, type Env } from "../../../src/server/adapters";
import { avatarKey, errorResponse, json, limitOf, takeBudget } from "../../../src/server/http";

const VIDEO_PREFIX = "avatar:v1:";
const JOB_PREFIX = "avatarjob:v1:";

function video(bytes: ArrayBuffer): Response {
  return new Response(bytes, {
    headers: { "Content-Type": "video/mp4", "Cache-Control": "public, max-age=86400" },
  });
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const word = avatarKey(new URL(request.url).searchParams.get("word") ?? "");
    if (!word) throw new ApiError(400, "bad_word", "Avatar videos are for single words or short phrases.");
    const adapter = pickAdapter(env);
    if (adapter.name === "demo") return json({ status: "unavailable", reason: "demo" });
    // Without the cache every view would cost credits, so refuse instead.
    if (!env.CACHE) throw new ApiError(503, "no_cache", "Avatar videos are switched off until the cache is set up.");

    const cached = await env.CACHE.get(VIDEO_PREFIX + word, "arrayBuffer");
    if (cached) return video(cached);

    const jobId = await env.CACHE.get(JOB_PREFIX + word);
    if (jobId) {
      const result = await adapter.getAvatar(jobId);
      if (result.status === "done" && result.videoUrl) {
        const res = await fetch(result.videoUrl);
        if (!res.ok) throw new ApiError(502, "download_failed", "The avatar video didn't download. Try again.");
        const bytes = await res.arrayBuffer();
        await env.CACHE.put(VIDEO_PREFIX + word, bytes);
        await env.CACHE.delete(JOB_PREFIX + word);
        return video(bytes);
      }
      if (result.status === "failed") {
        await env.CACHE.delete(JOB_PREFIX + word);
        throw new ApiError(502, result.error ?? "failed", "The avatar couldn't sign that word. Try again later.");
      }
      return json({ status: "pending" }, 202);
    }

    if (!(await takeBudget(env, "avatar", limitOf(env.AVATAR_DAILY_LIMIT, 40)))) {
      throw new ApiError(503, "daily_budget", "New avatar words are paused for today. Words already made still play.");
    }
    let started: Awaited<ReturnType<typeof adapter.startAvatar>>;
    try {
      started = await adapter.startAvatar(word);
    } catch (err) {
      if (err instanceof ApiError && ["insufficient_credits", "account_suspended", "quota_exceeded"].includes(err.code)) {
        return json({ status: "unavailable", reason: "no_credits" });
      }
      throw err;
    }
    if ("unavailable" in started) return json({ status: "unavailable" });
    await env.CACHE.put(JOB_PREFIX + word, started.id, { expirationTtl: 60 * 60 * 24 });
    return json({ status: "pending" }, 202);
  } catch (err) {
    return errorResponse(err);
  }
};
