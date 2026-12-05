"use client";

import { motion } from "motion/react";
import { Banknote } from "lucide-react";
import { useActions } from "@/components/app/Actions";
import { PageHead } from "@/components/app/Shell";
import { StatTile, TxRow } from "@/components/app/bits";
import { Button, Card, Empty } from "@/components/ui";
import { money } from "@/lib/currency";
import { useStore } from "@/lib/store";

export default function Income() {
  const { account: acc } = useStore();
  const open = useActions();
  if (!acc) return null;
  const fmt = (n: number) => money(n, acc.currency);
  const inflows = acc.transactions.filter((t) => t.type === "inflow");
  const total = inflows.reduce((a, t) => a + t.amount, 0);
  const assigned = acc.transactions.filter((t) => t.type === "fund").reduce((a, t) => a + t.amount, 0);
  const bySource = new Map<string, number>();
  inflows.forEach((t) => bySource.set(t.label, (bySource.get(t.label) ?? 0) + t.amount));
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]);
  const avg = inflows.length ? total / inflows.length : 0;
  const jobRate = total ? Math.min(100, Math.round((assigned / total) * 100)) : 0;
  const recent = inflows.slice(0, 8).reverse();
  const max = Math.max(1, ...recent.map((t) => t.amount));

  return (
    <div>
      <PageHead kicker="Receive money → give it a job" title="Income & inflows">
        <Button onClick={() => open({ k: "deposit" })}>Record inflow</Button>
      </PageHead>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile tone="ink" label="Total recorded inflows" value={fmt(total)} sub={`${inflows.length} deposits logged`} />
        <StatTile label="Average inflow" value={fmt(Math.round(avg))} sub="Per deposit" />
        <StatTile label="Given a job" value={`${jobRate}%`} sub={`${fmt(assigned)} funded into wallets`} />
        <StatTile label="Main Wallet available" value={fmt(acc.main)} sub="Awaiting assignment" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="text-sm font-medium text-fg-3">Earning consistency · last {recent.length} inflows</div>
          {recent.length ? (
            <div className="mt-6 flex h-56 items-end gap-3">
              {recent.map((t, i) => (
                <div key={t.id} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-[11px] text-fg-3 tabular">{money(t.amount, acc.currency, { compact: true })}</span>
                  <motion.div className="w-full rounded-t-xl bg-mint" initial={{ height: 0 }} animate={{ height: `${(t.amount / max) * 170}px` }} transition={{ delay: i * 0.05, duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
                  <span className="text-xs font-medium text-fg-3">#{t.seq}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6"><Empty icon={<Banknote size={22} />} title="No inflows yet" body="Record salary, side-hustle or allowance inflows to see how consistent your earnings are." /></div>
          )}
        </Card>
        <Card>
          <div className="text-sm font-medium text-fg-3">By source</div>
          <div className="mt-4 space-y-4">
            {sources.length ? sources.map(([s, v]) => (
              <div key={s}>
                <div className="flex justify-between text-sm"><span className="font-medium">{s}</span><span className="tabular text-fg-2">{fmt(v)}</span></div>
                <div className="mt-2 h-1.5 rounded-full bg-subtle"><div className="h-full rounded-full bg-teal" style={{ width: `${(v / total) * 100}%` }} /></div>
              </div>
            )) : <p className="text-sm text-fg-3">Sources appear as you log inflows.</p>}
          </div>
          {inflows.length > 0 && inflows.length < 3 && <p className="mt-6 rounded-xl bg-mint-surface p-3 text-sm text-fg-2">Irregular income? Build a buffer wallet worth one lean month before increasing lifestyle spending.</p>}
        </Card>
      </div>
      {inflows.length > 0 && (
        <Card className="mt-4">
          <div className="text-sm font-medium text-fg-3">Inflow ledger</div>
          <div className="mt-2 divide-y divide-divider">{inflows.map((t) => <TxRow key={t.id} t={t} wallets={acc.wallets} currency={acc.currency} />)}</div>
        </Card>
      )}
    </div>
  );
}
