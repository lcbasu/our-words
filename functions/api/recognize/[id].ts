import type { PagesFunction } from "../../../src/server/cf";
import { pickAdapter, type Env } from "../../../src/server/adapters";
import { errorResponse, json } from "../../../src/server/http";

export const onRequestGet: PagesFunction<Env, "id"> = async ({ params, env }) => {
  try {
    const adapter = pickAdapter(env);
    let id = String(params.id);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep as is */
    }
    const result = await adapter.getRecognition(id);
    return json({ ...result, adapter: adapter.name });
  } catch (err) {
    return errorResponse(err);
  }
};
