import type { PagesFunction } from "../../src/server/cf";
import { DEFAULTS, pickAdapter, type Env } from "../../src/server/adapters";
import { budgetUsed, json, limitOf } from "../../src/server/http";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const adapter = pickAdapter(env);
  const live = adapter.name === "live";
  return json({
    adapter: adapter.name,
    label: live ? "Live: Sign-Speak IRIS 5" : "Demo: canned answers, no video is analysed",
    recognitionModel: live ? env.RECOGNITION_MODEL || DEFAULTS.recognitionModel : null,
    avatarModel: live ? env.AVATAR_MODEL || DEFAULTS.avatarModel : null,
    avatarCache: Boolean(env.CACHE),
    today: {
      recognize: { used: await budgetUsed(env, "recognize"), limit: limitOf(env.RECOGNIZE_DAILY_LIMIT, 400) },
      avatar: { used: await budgetUsed(env, "avatar"), limit: limitOf(env.AVATAR_DAILY_LIMIT, 40) },
    },
    storesVideo: false,
  });
};
