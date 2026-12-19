// The small slice of Cloudflare's runtime types this app uses. Declared here
// instead of pulling @cloudflare/workers-types into the global scope, where
// its globals clash with the browser DOM types the app also needs.

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  put(key: string, value: string | ArrayBuffer, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface PagesContext<Env, P extends string = never> {
  request: Request;
  env: Env;
  params: Record<P, string | string[]>;
  waitUntil(promise: Promise<unknown>): void;
}

export type PagesFunction<Env, P extends string = never> = (ctx: PagesContext<Env, P>) => Response | Promise<Response>;
