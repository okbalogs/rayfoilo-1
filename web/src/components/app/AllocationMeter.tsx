"use client";

import Link from "next/link";
import { Bar, cn } from "@/components/ui";
import { money } from "@/lib/currency";
import { activeAllocation, capFor } from "@/lib/limits";
import { PLANS } from "@/lib/plans";
import { useStore } from "@/lib/store";

/** Active allocation against the plan's limit (combined wallet balances, all profiles). */
export function AllocationMeter({ className }: { className?: string }) {
  const { state } = useStore();
  const used = activeAllocation(state.accounts);
  const cap = capFor(state.plan);
  const unlimited = !Number.isFinite(cap);
  const over = !unlimited && used > cap;
  return (
    <div className={cn("rounded-[22px] bg-white p-4 ring-1 ring-ink-800/[0.06] sm:p-5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">Active allocation</span>
        <span className="text-sm tabular text-fg-2">
          {money(used, "NGN", { compact: used >= 10_000_000 })} {unlimited ? "· unlimited" : `of ${PLANS.find((p) => p.tier === state.plan)?.cap}`}
        </span>
      </div>
      {!unlimited && <Bar value={Math.min(used, cap)} max={cap} color={over ? "#FF8A65" : "#00E599"} className="mt-3 h-2" />}
      <p className="mt-2 text-xs text-fg-3">
        Money in your wallets across all profiles. The Main Wallet and archived wallets don&apos;t count; spending frees room, moving between wallets doesn&apos;t.
      </p>
    </div>
  );
}

/** Shown after a downgrade (or rate change) leaves wallets above the plan's limit. Nothing is deleted. */
export function OverLimitBanner() {
  const { state } = useStore();
  const used = activeAllocation(state.accounts);
  const cap = capFor(state.plan);
  if (!Number.isFinite(cap) || used <= cap) return null;
  return (
    <div className="rounded-3xl bg-sun/40 px-4 py-3 text-sm text-ink-800">
      <span className="font-semibold">Your wallets hold {money(used, "NGN")}, above your {state.plan} plan&apos;s {PLANS.find((p) => p.tier === state.plan)?.cap} limit.</span> Nothing has been deleted and you can keep spending and moving money. To fund wallets again: record spending, move money back to the Main Wallet, archive wallets you&apos;re not using, or{" "}
      <Link href="/app/settings" className="font-semibold underline underline-offset-2">upgrade your plan</Link>.
    </div>
  );
}
