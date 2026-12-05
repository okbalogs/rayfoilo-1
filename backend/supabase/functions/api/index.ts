import "@supabase/functions-js/edge-runtime.d.ts";
import { createApp } from "./app.ts";
import { loadEnv } from "./env.ts";
import { supabaseStore } from "./supabase_store.ts";

const env = loadEnv(Deno.env.toObject());
const app = createApp({ env, store: supabaseStore(env), fetch: globalThis.fetch });

Deno.serve(app.fetch);
