import type { Env } from "../env.ts";

/** Origins the Capacitor app runs on (Android uses https://localhost by default). */
const APP_ORIGINS = ["https://localhost", "http://localhost", "capacitor://localhost", "ionic://localhost"];

export function allowedOrigins(env: Env) {
  return [...new Set([new URL(env.APP_URL).origin, ...env.CORS_ORIGINS.map((o) => new URL(o).origin), ...APP_ORIGINS])];
}
