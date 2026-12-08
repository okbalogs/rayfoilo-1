"use client";

import { Download, Receipt, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useActions } from "@/components/app/Actions";
import { DetectedInbox } from "@/components/app/Detection";
import { PageHead } from "@/components/app/Shell";
import { StatTile, TxRow } from "@/components/app/bits";
import { Button, Card, Empty, cn } from "@/components/ui";
import { money } from "@/lib/currency";
import { useStore } from "@/lib/store";
import type { TxType } from "@/lib/types";

const FILTERS: { k: "all" | TxType; l: string }[] = [
  { k: "all", l: "All" },
  { k: "inflow", l: "Inflows" },
  { k: "expense", l: "Expenses" },
  { k: "fund", l: "Funding" },
  { k: "move", l: "Moves" },
  { k: "goal", l: "Goals" },
  { k: "exchange", l: "Exchange" },
  { k: "transfer", l: "Transfers" },
];

export default function Transactions() {
  const { account: acc, actions } = useStore();
  const open = useActions();
  const [f, setF] = useState<"all" | TxType>("all");
  const [q, setQ] = useState("");
  const list = useMemo(() => (acc?.transactions ?? []).filter((t) => (f === "all" || t.type === f) && t.label.toLowerCase().includes(q.toLowerCase())), [acc, f, q]);
  if (!acc) return null;
  const fmt = (n: number) => money(n, acc.currency);
  const inflow = acc.transactions.filter((t) => t.type === "inflow").reduce((a, t) => a + t.amount, 0);
  const out = acc.transactions.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0);

  function exportCsv() {
    const rows = [["#", "Type", "Description", "Wallet", "Amount", "Currency", "Status"], ...acc!.transactions.map((t) => [t.seq, t.type, t.label, acc!.wallets.find((w) => w.id === t.walletId)?.name ?? "", t.amount, acc!.currency, t.status])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `rayfolio-${acc!.name.toLowerCase().replace(/\s+/g, "-")}-ledger.csv`;
    a.click();
  }

  return (
    <div>
      <PageHead kicker="Ledger" title="Transactions">
        <Button variant="outline" onClick={exportCsv} disabled={!acc.transactions.length}><Download size={16} /> Export CSV</Button>
        <Button onClick={() => open({ k: "spend" })}>Record transaction</Button>
      </PageHead>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Total inflow" value={`+${fmt(inflow)}`} sub="Recorded deposits" />
        <StatTile label="Total outflow" value={`−${fmt(out)}`} sub="Expenses & debits" />
        <StatTile tone="ink" label="Net position" value={fmt(inflow - out)} sub="Recorded balance" />
        <StatTile label="Entries" value={String(acc.transactions.length)} sub="Logged transactions" />
      </div>
      <div className="mt-4 empty:hidden">
        <DetectedInbox limit={20} />
      </div>
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1">
            {FILTERS.map((x) => (
              <button key={x.k} onClick={() => setF(x.k)} className={cn("shrink-0 rounded-full px-4 py-2 text-sm transition", f === x.k ? "bg-ink-800 text-white" : "text-fg-2 hover:bg-subtle")}>
                {x.l}
              </button>
            ))}
          </div>
          <label className="flex h-10 items-center gap-2 rounded-full border border-ink-800/10 px-4 focus-within:border-ink-800">
            <Search size={15} className="text-fg-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-36 bg-transparent text-sm outline-none" />
          </label>
        </div>
        {list.length ? (
          <div className="mt-3 divide-y divide-divider">
            {list.map((t) => (
              <TxRow key={t.id} t={t} wallets={acc.wallets} currency={acc.currency} onDelete={() => actions.deleteTx(t.id)} />
            ))}
          </div>
        ) : (
          <div className="mt-6">
            <Empty icon={<Receipt size={22} />} title="Nothing here yet" body="Inflows, spending, wallet funding and moves will all appear in this ledger, each with a status." />
          </div>
        )}
      </Card>
    </div>
  );
}
