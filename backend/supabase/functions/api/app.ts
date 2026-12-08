import { aiProvider } from "./services/grok.ts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import type { AppEnv, Deps } from "./context.ts";
import { ApiError } from "./lib/errors.ts";
import { allowedOrigins } from "./lib/origins.ts";
import { ai } from "./routes/ai.ts";
import { billing } from "./routes/billing.ts";
import { fx } from "./routes/fx.ts";
import { me } from "./routes/me.ts";
import { membership, verify } from "./routes/membership.ts";

/**
 * The `api` Edge Function. Supabase serves it at
 * https://<project>.supabase.co/functions/v1/api, so routes live under /api.
 */
export function createApp(deps: Deps) {
  const origins = allowedOrigins(deps.env);
  const app = new Hono<AppEnv>().basePath("/api");

  app.use(
    "*",
    cors({
      origin: (o) => (origins.includes(o) ? o : null),
      allowHeaders: ["authorization", "content-type", "apikey", "x-client-info"],
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      maxAge: 86400,
    }),
  );
  // JSON API: forbid framing and sniffing, never cache personal data.
  app.use("*", secureHeaders({ crossOriginResourcePolicy: "cross-origin", contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }));
  app.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.use("*", bodyLimit({ maxSize: 200_000, onError: (c) => c.json({ error: { code: "too_large", message: "Request is too large." } }, 413) }));
  app.use("*", async (c, next) => {
    c.set("deps", deps);
    await next();
  });

  app.get("/health", (c) => c.json({ ok: true, ai: deps.env.XAI_API_KEY ? aiProvider(deps.env).name : false, billing: !!deps.env.PAYSTACK_SECRET_KEY }));
  app.route("/v1/me", me);
  app.route("/v1/ai", ai);
  app.route("/v1/billing", billing);
  app.route("/v1/fx", fx);
  app.route("/v1/membership", membership);
  app.route("/v1/verify", verify);

  app.notFound((c) => c.json({ error: { code: "not_found", message: "Not found." } }, 404));
  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message, ...err.extra } }, err.status);
    if (err instanceof HTTPException) return c.json({ error: { code: "http_error", message: err.message } }, err.status);
    console.error(err);
    return c.json({ error: { code: "server_error", message: "Something went wrong on our side." } }, 500);
  });
  return app;
}
