import type { PagesFunction } from "../../../src/server/cf";
import { demoAdapter, pickAdapter, type Env } from "../../../src/server/adapters";
import { errorResponse, json } from "../../../src/server/http";

export const onRequestGet: PagesFunction<Env, "id"> = async ({ params, env }) => {
  try {
    let id = String(params.id);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep as is */
    }
    // Demo ids are answered by the demo adapter even when live is on (credit fallback).
    const adapter = id.startsWith("demo_") ? demoAdapter() : pickAdapter(env);
    const result = await adapter.getRecognition(id);
    return json({ ...result, adapter: adapter.name });
  } catch (err) {
    return errorResponse(err);
  }
};
