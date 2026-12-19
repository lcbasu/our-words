import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestGet as status } from "../../functions/api/status";
import { onRequestPost as recognize } from "../../functions/api/recognize/index";
import { onRequestGet as poll } from "../../functions/api/recognize/[id]";
import { onRequestGet as avatar } from "../../functions/api/avatar/index";
import { avatarKey, takeBudget } from "../../src/server/http";
import type { Env } from "../../src/server/adapters";
import type { KVNamespace } from "../../src/server/cf";

class MemoryKV implements KVNamespace {
  map = new Map<string, string | ArrayBuffer>();
  async get(key: string, type?: "arrayBuffer"): Promise<any> {
    const v = this.map.get(key);
    if (v === undefined) return null;
    if (type === "arrayBuffer") return v instanceof ArrayBuffer ? v : new TextEncoder().encode(v).buffer;
    return typeof v === "string" ? v : new TextDecoder().decode(v);
  }
  async put(key: string, value: string | ArrayBuffer) {
    this.map.set(key, value);
  }
  async delete(key: string) {
    this.map.delete(key);
  }
}

function ctx(env: Env, request: Request, params: Record<string, string> = {}) {
  return { env, request, params, waitUntil: () => undefined } as any;
}

afterEach(() => vi.unstubAllGlobals());

describe("/api/status", () => {
  it("reports the demo adapter without a key", async () => {
    const res = await status(ctx({}, new Request("https://x/api/status")));
    const body = (await res.json()) as any;
    expect(body.adapter).toBe("demo");
    expect(body.storesVideo).toBe(false);
  });
  it("reports the live adapter and model with a key, without exposing it", async () => {
    const res = await status(ctx({ SIGN_SPEAK_API_KEY: "test-key-123" }, new Request("https://x/api/status")));
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ adapter: "live", recognitionModel: "iris.5.glance" });
    expect(text).not.toContain("test-key-123");
  });
});

describe("/api/recognize in demo mode", () => {
  it("accepts a clip and returns a canned reading", async () => {
    const req = new Request("https://x/api/recognize", {
      method: "POST",
      headers: { "x-video-type": "video/webm;codecs=vp8", "x-target": encodeURIComponent("Milk?"), "x-attempt": "2" },
      body: "AAAA",
    });
    const res = await recognize(ctx({}, req));
    expect(res.status).toBe(202);
    const { id } = (await res.json()) as any;
    const r = await poll(ctx({}, new Request(`https://x/api/recognize/${id}`), { id }));
    expect(await r.json()).toMatchObject({ status: "done", text: "milk", adapter: "demo" });
  });
  it("rejects non-video and malformed bodies", async () => {
    const bad = await recognize(ctx({}, new Request("https://x", { method: "POST", headers: { "x-video-type": "text/html" }, body: "AAAA" })));
    expect(bad.status).toBe(415);
    const junk = await recognize(ctx({}, new Request("https://x", { method: "POST", headers: { "x-video-type": "video/mp4" }, body: "<script>" })));
    expect(junk.status).toBe(400);
  });
});

describe("/api/recognize live budget", () => {
  it("stops paid calls once the daily budget is spent, with an honest error", async () => {
    const kv = new MemoryKV();
    const env: Env = { SIGN_SPEAK_API_KEY: "k", CACHE: kv, RECOGNIZE_DAILY_LIMIT: "1" };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "slrtx_9", status: "queued" }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const make = () => new Request("https://x", { method: "POST", headers: { "x-video-type": "video/mp4", "x-target": "milk" }, body: "AAAA" });
    const first = (await (await recognize(ctx(env, make()))).json()) as any;
    expect(first).toMatchObject({ id: "slrtx_9", adapter: "live" });
    const res2 = await recognize(ctx(env, make()));
    expect(res2.status).toBe(503);
    expect(((await res2.json()) as any).error.code).toBe("daily_budget");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("/api/avatar", () => {
  it("returns unavailable in demo mode", async () => {
    const res = await avatar(ctx({}, new Request("https://x/api/avatar?word=milk")));
    expect(await res.json()).toEqual({ status: "unavailable", reason: "demo" });
  });

  it("renders once, then serves every later request from the cache", async () => {
    const kv = new MemoryKV();
    const env: Env = { SIGN_SPEAK_API_KEY: "k", CACHE: kv };
    const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/sign/generations") && init?.method === "POST") return new Response(JSON.stringify({ id: "slggen_1", status: "queued" }), { status: 202 });
      if (u.endsWith("/sign/generations/slggen_1"))
        return new Response(JSON.stringify({ id: "slggen_1", status: "completed", output: { url: "https://files.example/v.mp4" } }));
      if (u === "https://files.example/v.mp4") return new Response(mp4);
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const get = () => avatar(ctx(env, new Request("https://x/api/avatar?word=Milk%3F")));

    expect((await get()).status).toBe(202); // starts the render
    const ready = await get(); // completes, downloads, caches
    expect(ready.headers.get("content-type")).toBe("video/mp4");
    expect(new Uint8Array(await ready.arrayBuffer())).toEqual(mp4);
    const callsBefore = fetchMock.mock.calls.length;
    const cached = await get();
    expect(cached.headers.get("content-type")).toBe("video/mp4");
    expect(fetchMock.mock.calls.length).toBe(callsBefore); // no API call, no credit spent
    expect(fetchMock.mock.calls.filter(([u, i]) => String(u).endsWith("/sign/generations") && (i as RequestInit)?.method === "POST")).toHaveLength(1);
  });

  it("refuses to render without the cache, to protect credits", async () => {
    const res = await avatar(ctx({ SIGN_SPEAK_API_KEY: "k" }, new Request("https://x/api/avatar?word=milk")));
    expect(res.status).toBe(503);
  });

  it("rejects words that are not words", async () => {
    const res = await avatar(ctx({}, new Request("https://x/api/avatar?word=%3Cscript%3E")));
    expect(res.status).toBe(400);
  });
});

describe("helpers", () => {
  it("normalises avatar keys", () => {
    expect(avatarKey("  Bath   Time? ")).toBe("bath time");
    expect(avatarKey("x".repeat(41))).toBeNull();
    expect(avatarKey("milk<script>")).toBeNull();
  });
  it("counts a daily budget", async () => {
    const env: Env = { CACHE: new MemoryKV() };
    expect(await takeBudget(env, "avatar", 2)).toBe(true);
    expect(await takeBudget(env, "avatar", 2)).toBe(true);
    expect(await takeBudget(env, "avatar", 2)).toBe(false);
  });
});

describe("when the live account is out of credits", () => {
  it("falls back to a labelled canned reading instead of breaking practice", async () => {
    const env: Env = { SIGN_SPEAK_API_KEY: "k", CACHE: new MemoryKV() };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: "insufficient_credits" } }), { status: 402 })));
    const req = new Request("https://x", { method: "POST", headers: { "x-video-type": "video/mp4", "x-target": "milk", "x-attempt": "2" }, body: "AAAA" });
    const res = await recognize(ctx(env, req));
    expect(res.status).toBe(202);
    const body = (await res.json()) as any;
    expect(body.adapter).toBe("demo");
    expect(body.fallback).toMatch(/canned sample/);
    const r = await poll(ctx(env, new Request(`https://x/api/recognize/${body.id}`), { id: body.id }));
    expect(await r.json()).toMatchObject({ status: "done", text: "milk", adapter: "demo" });
  });

  it("never fakes an answer for other failures, such as a quota limit", async () => {
    const env: Env = { SIGN_SPEAK_API_KEY: "k", CACHE: new MemoryKV() };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: "quota_exceeded" } }), { status: 429 })));
    const req = new Request("https://x", { method: "POST", headers: { "x-video-type": "video/mp4", "x-target": "milk" }, body: "AAAA" });
    const res = await recognize(ctx(env, req));
    expect(res.status).toBe(429);
    expect(((await res.json()) as any).fallback).toBeUndefined();
  });

  it("shows the avatar placeholder instead of an error", async () => {
    const env: Env = { SIGN_SPEAK_API_KEY: "k", CACHE: new MemoryKV() };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: "insufficient_credits" } }), { status: 402 })));
    const res = await avatar(ctx(env, new Request("https://x/api/avatar?word=milk")));
    expect(await res.json()).toEqual({ status: "unavailable", reason: "no_credits" });
  });
});
