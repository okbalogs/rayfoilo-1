"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Globe, PiggyBank, Repeat, Wallet as WalletIcon, X } from "lucide-react";
import { cn } from "@/components/ui";
import { money, type Currency } from "@/lib/currency";
import type { Transaction, Wallet } from "@/lib/types";

const TX_META: Record<Transaction["type"], { icon: typeof ArrowUpRight; tone: string; sign: 1 | -1 | 0 }> = {
  inflow: { icon: ArrowDownLeft, tone: "bg-mint text-ink-900", sign: 1 },
  expense: { icon: ArrowUpRight, tone: "bg-[#FFAB8A] text-ink-900", sign: -1 },
  fund: { icon: WalletIcon, tone: "bg-[#C4F27A] text-ink-900", sign: 0 },
  move: { icon: ArrowLeftRight, tone: "bg-[#7CD9DB] text-ink-900", sign: 0 },
  goal: { icon: PiggyBank, tone: "bg-sun text-ink-900", sign: 0 },
  exchange: { icon: Globe, tone: "bg-[#9AD4FF] text-ink-900", sign: 0 },
  transfer: { icon: Repeat, tone: "bg-[#E9C8FF] text-ink-900", sign: 0 },
};

const STATUS_TONE: Record<Transaction["status"], string> = {
  Completed: "bg-mint-surface text-ink-800",
  Pending: "bg-subtle text-fg-2",
  Exception: "bg-sun/40 text-ink-800",
  Overspend: "bg-coral/25 text-ink-800",
};

export function TxRow({ t, wallets, currency, onDelete }: { t: Transaction; wallets: Wallet[]; currency: Currency; onDelete?: () => void }) {
  const m = TX_META[t.type];
  const w = wallets.find((x) => x.id === t.walletId);
  const Icon = m.icon;
  return (
    <div className="group flex items-center gap-3 py-3 sm:gap-4">
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", m.tone)}>
        <Icon size={18} strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{t.label}</div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[13px] text-fg-3">
          <span className="capitalize">{t.type}</span>
          {w && <span className="truncate">· {w.name}</span>}
        </div>
      </div>
      <span className={cn("hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline", STATUS_TONE[t.status])}>{t.status}</span>
      <span className={cn("heading shrink-0 text-right text-[16px] tabular sm:min-w-28", m.sign === 0 && "text-fg-2")}>
        {m.sign === 1 ? "+" : m.sign === -1 ? "−" : ""}
        {money(t.amount, currency)}
      </span>
      {onDelete && (
        <button onClick={onDelete} className="hidden h-8 w-8 place-items-center rounded-full text-fg-3 opacity-0 transition hover:bg-red-500/10 hover:text-red-700 focus:opacity-100 group-hover:opacity-100 sm:grid" aria-label="Delete entry">
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export function StatTile({ label, value, sub, className, tone = "white" }: { label: string; value: string; sub?: string; className?: string; tone?: "white" | "ink" | "mint" }) {
  const dark = tone === "ink";
  return (
    <div className={cn("min-w-0 rounded-[22px] p-4 sm:p-5", tone === "ink" ? "bg-ink-800 text-white" : tone === "mint" ? "bg-mint" : "bg-white ring-1 ring-ink-800/[0.06]", className)}>
      <div className={cn("text-[13px] font-medium", dark ? "text-white/60" : tone === "mint" ? "text-ink-800/70" : "text-fg-3")}>{label}</div>
      <div className="heading mt-1.5 truncate text-[1.6rem] leading-none tabular sm:text-[1.85rem]">{value}</div>
      {sub && <div className={cn("mt-1.5 text-xs", dark ? "text-white/60" : tone === "mint" ? "text-ink-800/70" : "text-fg-3")}>{sub}</div>}
    </div>
  );
}
