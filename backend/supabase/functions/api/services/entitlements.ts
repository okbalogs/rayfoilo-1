import type { Store, Subscription } from "../store.ts";
import { isPaidTier, type Tier } from "./plans.ts";

/** Grace after a missed renewal before falling back to Junior (Paystack retries the card meanwhile). */
const GRACE_MS = 3 * 24 * 3600 * 1000;

/**
 * The plan a user is entitled to right now, worked out from the subscription on
 * every read so nothing can drift: a cancelled plan runs out at the end of the
 * paid period.
 */
export function effectiveTier(sub: Pick<Subscription, "tier" | "status" | "currentPeriodEnd"> | undefined, now = new Date()): Tier {
  if (!sub || !isPaidTier(sub.tier)) return "Junior";
  const end = sub.currentPeriodEnd?.getTime() ?? 0;
  if (sub.status === "active" || sub.status === "attention") return end + GRACE_MS > now.getTime() ? sub.tier : "Junior";
  return end > now.getTime() ? sub.tier : "Junior";
}

export async function planOf(store: Store, userId: string) {
  const sub = await store.getSubscription(userId);
  const tier = effectiveTier(sub);
  return {
    tier,
    status: tier === "Junior" ? "free" : sub!.status,
    renews: tier !== "Junior" && sub!.status === "active",
    currentPeriodEnd: tier === "Junior" ? null : (sub!.currentPeriodEnd?.toISOString() ?? null),
    canManage: tier !== "Junior" && !!sub!.subscriptionCode,
  };
}
