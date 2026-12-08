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

/**
 * After the server refused a save for going over the plan's limit: undo only the wallet funding
 * that isn't saved on the server yet, newest first, until the total is back under the limit.
 * Every other change (spending, income, goals, moves made offline) stays. The money goes back
 * to each profile's Main Wallet, recorded as a move. Changes `accounts` in place.
 */
export function undoExcessFunding(accounts: Account[], savedTxIds: Set<string>, tier: PlanTier, now = Date.now()) {
  const cap = capFor(tier);
  let excess = activeAllocation(accounts) - cap;
  let undone = 0;
  if (!Number.isFinite(cap) || excess <= 0) return { undone, under: true };
  const unsaved = accounts
    .flatMap((acc) => acc.transactions.filter((t) => t.type === "fund" && !savedTxIds.has(t.id)).map((t) => ({ acc, t })))
    .sort((a, b) => (b.t.at ?? 0) - (a.t.at ?? 0) || b.t.seq - a.t.seq);
  for (const { acc, t } of unsaved) {
    if (excess <= 0) break;
    const w = acc.wallets.find((x) => x.id === t.walletId);
    if (!w) continue;
    const amt = Math.min(t.amount, Math.max(0, w.balance), Math.ceil(convert(excess, "NGN", acc.currency)));
    if (amt <= 0) continue;
    w.balance -= amt;
    let left = amt;
    for (const s of [...w.subwallets].sort((a, b) => b.balance - a.balance)) {
      const take = Math.min(left, Math.max(0, s.balance));
      s.balance -= take;
      left -= take;
    }
    acc.main += amt;
    acc.seq += 1;
    acc.transactions.unshift({ id: `t_${Math.random().toString(36).slice(2, 9)}`, seq: acc.seq, type: "move", amount: amt, label: `Funding undone: ${w.name} → Main Wallet (plan limit)`, walletId: w.id, status: "Completed", at: now, system: true });
    excess -= convert(amt, acc.currency, "NGN");
    undone += convert(amt, acc.currency, "NGN");
  }
  return { undone, under: excess <= 0.5 };
}
