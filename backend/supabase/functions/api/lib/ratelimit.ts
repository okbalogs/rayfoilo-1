import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../context.ts";
import { sha256 } from "./crypto.ts";
import { ApiError } from "./errors.ts";

/** The caller's IP as seen by Supabase's edge (first entry of X-Forwarded-For). */
export function clientIp(headers: Headers) {
  return (headers.get("cf-connecting-ip") || headers.get("x-forwarded-for")?.split(",")[0] || headers.get("x-real-ip") || "unknown").trim();
}

/**
 * Fixed-window rate limit backed by Postgres (works across function instances).
 * Keys are hashed, so raw IP addresses are never stored. If the limiter itself fails,
 * the request goes through: a database hiccup shouldn't lock everyone out.
 */
export function rateLimit(name: string, max: number, windowSeconds: number, by: "ip" | "user" = "ip"): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const who = by === "user" ? c.var.user?.id : clientIp(c.req.raw.headers);
    if (!who) return next();
    const key = `${name}:${(await sha256(`${by}:${who}`)).slice(0, 32)}`;
    let hits = 0;
    try {
      hits = await c.var.deps.store.takeRateLimit(key, windowSeconds);
    } catch (e) {
      console.error("rate limiter unavailable", e);
    }
    if (hits > max) {
      c.header("Retry-After", String(windowSeconds));
      throw new ApiError(429, "rate_limited", "Too many attempts. Please wait a few minutes and try again.");
    }
    await next();
  };
}
