import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { requireUser } from "../lib/auth.ts";
import { rateLimit } from "../lib/ratelimit.ts";
import { ApiError } from "../lib/errors.ts";
import { body } from "../lib/validate.ts";
import { planOf } from "../services/entitlements.ts";
import { paystack } from "../services/paystack.ts";

export const NG_PHONE = /^(\+?234|0)[789][01]\d{8}$/;

/*
 * Profile and plan in one call. Sign-up, sign-in, password changes and resets are
 * Supabase Auth, called from the app directly.
 */
export const me = new Hono<AppEnv>()
  .use(requireUser)
  .get("/", async (c) => {
    const { store } = c.var.deps;
    const u = c.var.user;
    const [profile, plan] = await Promise.all([store.getProfile(u.id), planOf(store, u.id)]);
    return c.json({ user: { id: u.id, email: u.email, firstName: profile?.firstName ?? "", lastName: profile?.lastName ?? "", phone: profile?.phone ?? undefined }, plan });
  })

  .patch("/", async (c) => {
    const input = await body(
      c,
      z.object({
        firstName: z.string().trim().min(1).max(60).optional(),
        lastName: z.string().trim().max(60).optional(),
        phone: z
          .string()
          .trim()
          .transform((s) => s.replace(/[\s-]/g, ""))
          .refine((s) => s === "" || NG_PHONE.test(s), "Enter a Nigerian number like 0803 123 4567.")
          .optional(),
      }),
    );
    const u = c.var.user;
    const p = await c.var.deps.store.updateProfile(u.id, { ...input, phone: input.phone === undefined ? undefined : input.phone || null });
    return c.json({ user: { id: u.id, email: u.email, firstName: p.firstName, lastName: p.lastName, phone: p.phone ?? undefined } });
  })

  /** Deletes the account and everything in it, after stopping any paid plan. */
  // 5 tries per 15 minutes: the password check here must not become a password-guessing oracle.
  .delete("/", rateLimit("delete-account", 5, 900, "user"), async (c) => {
    // Password users confirm with their password; Google-only users (no password) type DELETE.
    const { password, confirm } = await body(c, z.object({ password: z.string().min(1).optional(), confirm: z.string().optional() }));
    const { store } = c.var.deps;
    const u = c.var.user;
    if (u.hasPassword) {
      if (!password || !(await store.checkPassword(u.email, password))) throw new ApiError(400, "wrong_password", "That password is not right.", { field: "password" });
    } else if (confirm?.trim().toUpperCase() !== "DELETE") {
      throw new ApiError(400, "confirm_required", 'Type DELETE to confirm.', { field: "confirm" });
    }
    const sub = await store.getSubscription(u.id);
    if (sub?.subscriptionCode && sub.emailToken && (sub.status === "active" || sub.status === "attention")) {
      await paystack(c.var.deps).disableSubscription(sub.subscriptionCode, sub.emailToken);
    }
    await store.deleteUser(u.id); // cascades to every table
    return c.body(null, 204);
  });
