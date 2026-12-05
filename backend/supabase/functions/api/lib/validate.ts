import type { Context } from "hono";
import type { z } from "zod";
import { ApiError } from "./errors.ts";

/** Parses the JSON body against a schema; 400 with the first problem otherwise. */
export async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError(400, "invalid_json", "Send a JSON body.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new ApiError(400, "invalid_input", i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message, { field: i.path.join(".") || undefined });
  }
  return r.data;
}
