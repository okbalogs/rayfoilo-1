import { convert } from "./currency.ts";
import { PLANS, type PlanTier } from "./plans.ts";
import type { Account } from "./types.ts";

/*
 * Plan allocation limits (master AI script, section 11):
 *  - the limit is on the combined balances of active wallets, across all profiles, in NGN;
 *  - money in the Main Wallet is unallocated and doesn't count; archived wallets don't count;
 *  - moving between wallets doesn't free capacity, spending does (both follow from the sum);
 *  - going over after a downgrade deletes nothing: funding just pauses until it's back under.
 */
export const capFor = (tier: PlanTier) => PLANS.find((p) => p.tier === tier)?.capValue ?? 500_000;

/** Combined active wallet balances across all profiles, in NGN. */
export function activeAllocation(accounts: Account[]) {
  return accounts.reduce((sum, a) => sum + convert(a.wallets.reduce((s, w) => s + Math.max(0, w.balance), 0), a.currency, "NGN"), 0);
}

/** How much more (in NGN) may go into wallets on this plan. Infinity on Partner. */
export function headroom(accounts: Account[], tier: PlanTier) {
  return Math.max(0, capFor(tier) - activeAllocation(accounts));
}

/** The most a profile can still fund, in its own currency. */
export function roomIn(acc: Account, accounts: Account[], tier: PlanTier) {
  const room = headroom(accounts, tier);
  return Number.isFinite(room) ? Math.floor(convert(room, "NGN", acc.currency)) : Number.POSITIVE_INFINITY;
}
