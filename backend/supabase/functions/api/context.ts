import type { Env } from "./env.ts";
import type { AuthedUser, Store } from "./store.ts";

export type Deps = {
  env: Env;
  store: Store;
  /** Outbound HTTP (xAI, Paystack, FX). Swapped for a fake in tests. */
  fetch: typeof fetch;
};

export type AppEnv = {
  Variables: {
    deps: Deps;
    user: AuthedUser;
  };
};
