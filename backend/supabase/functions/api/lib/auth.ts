import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../context.ts";
import { ApiError } from "./errors.ts";

/** Requires a Supabase access token: `Authorization: Bearer <access_token>`. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
  const user = await c.var.deps.store.userFromToken(token);
  if (!user) throw new ApiError(401, "session_expired", "Your session has ended. Sign in again.");
  c.set("user", user);
  await next();
});
