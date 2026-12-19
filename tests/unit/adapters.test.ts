import { describe, expect, it, vi } from "vitest";
import { DEMO_FIRST_TRY, demoAdapter, friendlyError, liveAdapter, mapRecognition, pickAdapter } from "../../src/server/adapters";

function fakeFetch(responses: Array<{ status?: number; body: unknown }>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const r = responses.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("pickAdapter", () => {
  it("uses the demo adapter until the secret exists", () => {
    expect(pickAdapter({}).name).toBe("demo");
    expect(pickAdapter({ SIGN_SPEAK_API_KEY: "  " }).name).toBe("demo");
  });
  it("switches to live when the secret is present", () => {
    expect(pickAdapter({ SIGN_SPEAK_API_KEY: "test-key" }).name).toBe("live");
  });
});

describe("live adapter", () => {
  it("starts a translation with the documented request shape", async () => {
    const { fn, calls } = fakeFetch([{ status: 202, body: { id: "slrtx_1", status: "queued" } }]);
    const a = liveAdapter({ RECOGNITION_MODEL: "iris.5.glance" }, "test-key", fn);
    const job = await a.startRecognition({ base64: "AAAA", mimeType: "video/mp4" });
    expect(job.id).toBe("slrtx_1");
    expect(calls[0].url).toBe("https://api.sign-speak.com/v1/sign/translations");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer test-key");
    expect(headers["Idempotency-Key"]).toMatch(/[0-9a-f-]{36}/);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      model: "iris.5.glance",
      input: { data: "AAAA", mime_type: "video/mp4" },
    });
  });

  it("maps translation status to the app's three states", async () => {
    expect(mapRecognition({ status: "queued" })).toEqual({ status: "pending" });
    expect(mapRecognition({ status: "in_progress" })).toEqual({ status: "pending" });
    expect(mapRecognition({ status: "completed", text: "milk", confidence: 0.7 })).toEqual({ status: "done", text: "milk", confidence: 0.7 });
    expect(mapRecognition({ status: "failed", error: { code: "processing_failed" } })).toEqual({ status: "failed", error: "processing_failed" });
  });

  it("polls a translation by id and rejects odd ids", async () => {
    const { fn, calls } = fakeFetch([{ body: { id: "slrtx_1", status: "completed", text: "more" } }]);
    const a = liveAdapter({}, "k", fn);
    expect(await a.getRecognition("slrtx_1")).toMatchObject({ status: "done", text: "more" });
    expect(calls[0].url).toBe("https://api.sign-speak.com/v1/sign/translations/slrtx_1");
    await expect(a.getRecognition("../admin")).rejects.toMatchObject({ code: "invalid_id" });
  });

  it("asks for an avatar on the paper colour with a stable idempotency key", async () => {
    const { fn, calls } = fakeFetch([{ status: 202, body: { id: "slggen_1", status: "queued" } }]);
    const a = liveAdapter({}, "k", fn);
    await a.startAvatar("bath time");
    const body = JSON.parse(String(calls[0].init.body));
    expect(calls[0].url).toBe("https://api.sign-speak.com/v1/sign/generations");
    expect(body).toMatchObject({ model: "slg.3.md", input: { text: "bath time" }, avatar: "v2-subject-2", background: "solid", background_color: "#F3EFE6" });
    expect((calls[0].init.headers as Record<string, string>)["Idempotency-Key"]).toMatch(/^our-words-avatar-v1-bath-time-\d{4}-\d{2}-\d{2}$/);
  });

  it("returns the avatar video URL when the generation completes", async () => {
    const { fn } = fakeFetch([
      { body: { id: "slggen_1", status: "in_progress" } },
      { body: { id: "slggen_1", status: "completed", output: { url: "https://files.example/v.mp4", file_id: "f", expires_at: 1 } } },
    ]);
    const a = liveAdapter({}, "k", fn);
    expect(await a.getAvatar("slggen_1")).toEqual({ status: "pending" });
    expect(await a.getAvatar("slggen_1")).toEqual({ status: "done", videoUrl: "https://files.example/v.mp4" });
  });

  it("turns API errors into words a parent can act on", async () => {
    const { fn } = fakeFetch([{ status: 402, body: { error: { code: "insufficient_credits" } } }]);
    const a = liveAdapter({}, "k", fn);
    await expect(a.startRecognition({ base64: "AAAA", mimeType: "video/mp4" })).rejects.toMatchObject({ status: 503, code: "insufficient_credits" });
    expect(friendlyError(429, "rate_limited").message).toMatch(/busy/);
    expect(friendlyError(422, "unsupported_media").status).toBe(422);
    expect(friendlyError(500, "internal_error").status).toBe(502);
  });
});

describe("demo adapter", () => {
  it("answers with canned readings and never pretends to see the video", async () => {
    const a = demoAdapter();
    const first = await a.startRecognition({ base64: "AAAA", mimeType: "video/mp4", target: "milk", attempt: 1 });
    expect((await a.getRecognition(first.id)).text).toBe(DEMO_FIRST_TRY.milk);
    const second = await a.startRecognition({ base64: "AAAA", mimeType: "video/mp4", target: "milk", attempt: 2 });
    expect((await a.getRecognition(second.id)).text).toBe("milk");
    const loud = await a.startRecognition({ base64: "AAAA", mimeType: "video/mp4", target: "too loud?", attempt: 1 });
    expect((await a.getRecognition(loud.id)).text).toBe("too loud");
  });
  it("has no avatar", async () => {
    expect(await demoAdapter().startAvatar("milk")).toEqual({ unavailable: true });
  });
});

describe("real IRIS 5 output from the live check (19 Dec 2026)", () => {
  it("counts the readings Iris actually returned", async () => {
    const { matchSign } = await import("../../src/lib/match");
    expect(matchSign("hello", "Hello!").verdict).toBe("match");
    expect(matchSign("book", "Book. Every day, my daughter and I read a book.").verdict).toBe("match");
    expect(matchSign("hello", "").verdict).toBe("nothing");
  });
});
