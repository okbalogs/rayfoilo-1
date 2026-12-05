"use client";

import { ArrowLeftRight, Minus, Pencil, Plus, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { useActions } from "@/components/app/Actions";
import { PageHead } from "@/components/app/Shell";
import { StatTile } from "@/components/app/bits";
import { Bar, Button, Card, Field, IconTile, Modal, cn, inputCls } from "@/components/ui";
import { CURRENCIES, money } from "@/lib/currency";
import { useStore } from "@/lib/store";
import type { Wallet } from "@/lib/types";

export default function Wallets() {
  const { account: acc, actions } = useStore();
  const open = useActions();
  const [edit, setEdit] = useState<Wallet | null>(null);
  const [subFor, setSubFor] = useState<Wallet | null>(null);
  if (!acc) return null;
  const fmt = (n: number) => money(n, acc.currency);
  const planned = acc.wallets.reduce((a, w) => a + w.planned, 0);
  const inWallets = acc.wallets.reduce((a, w) => a + w.balance, 0);
  const gap = acc.wallets.reduce((a, w) => a + Math.max(0, w.planned - w.balance), 0);

  return (
    <div>
      <PageHead kicker="Main Wallet & primary wallets" title="Wallets">
        <Button variant="outline" onClick={() => open({ k: "move" })}><ArrowLeftRight size={16} /> Move</Button>
        <Button variant="outline" onClick={() => open({ k: "wallet" })}><Plus size={16} /> New wallet</Button>
        <Button onClick={() => open({ k: "deposit" })}>Add money</Button>
      </PageHead>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile tone="ink" label="Main Wallet · unassigned" value={fmt(acc.main)} sub="Ready to fund wallets" />
        <StatTile label="Funded in wallets" value={fmt(inWallets)} sub={`${acc.wallets.filter((w) => w.balance > 0).length} of ${acc.wallets.length} wallets`} />
        <StatTile label="Planned allocation" value={fmt(planned)} sub={`Budget ${fmt(acc.budget)}`} />
        <StatTile label="Gap to plan" value={fmt(gap)} sub={gap ? "Still needs a job" : "Fully funded"} />
      </div>

      <Card tone="mint" className="mt-3 flex flex-col gap-4 sm:mt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="heading text-lg">Planned vs actual, kept separate</div>
          <p className="text-sm text-fg-2">Your plan never inflates cash. Balances only change when you deposit, fund, move or spend.</p>
        </div>
        <Button variant="dark" className="w-full sm:w-auto" onClick={actions.fundAll} disabled={acc.main <= 0 || gap <= 0}>
          <Wand2 size={16} /> Fund to plan {acc.main > 0 && gap > 0 && `(${fmt(Math.min(acc.main, gap))})`}
        </Button>
      </Card>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {acc.wallets.map((w) => {
          const pct = w.planned ? Math.round((Math.max(0, w.balance) / w.planned) * 100) : 0;
          return (
            <Card key={w.id} className="group flex flex-col">
              <div className="flex items-start justify-between">
                <IconTile icon={w.icon} color={w.color} size={48} />
                <div className="flex gap-1 opacity-60 transition group-hover:opacity-100">
                  <button onClick={() => setEdit(w)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-subtle" aria-label="Edit wallet"><Pencil size={14} /></button>
                  <button onClick={() => confirm(`Delete ${w.name}? Its balance returns to the Main Wallet.`) && actions.deleteWallet(w.id)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-red-500/10 hover:text-red-700" aria-label="Delete wallet"><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="mt-4 heading text-xl">{w.name}</div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className={cn("heading text-3xl tabular", w.balance < 0 && "text-red-700")}>{fmt(w.balance)}</span>
                <span className="text-sm text-fg-3">of {fmt(w.planned)}</span>
              </div>
              <Bar value={w.balance} max={w.planned} color={w.color} className="mt-3 h-2" />
              <div className="mt-1.5 text-xs text-fg-3">{w.balance < 0 ? "Over plan" : `${pct}% funded`}</div>

              {w.subwallets.length > 0 && (
                <div className="mt-5 space-y-2 border-t border-divider pt-4">
                  {w.subwallets.map((s) => (
                    <div key={s.id} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-fg-2"><span className="h-1.5 w-1.5 rounded-full" style={{ background: w.color }} />{s.name}</span>
                      <span className="tabular text-fg-3">{fmt(s.balance)} / {money(s.planned, acc.currency, { compact: true })}</span>
                    </div>
                  ))}
                </div>
              )}
              <button onClick={() => setSubFor(w)} className="mt-3 self-start text-xs font-medium text-mint-deep">+ Sub-wallet</button>

              <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
                <Button size="sm" variant="dark" onClick={() => open({ k: "fund", walletId: w.id })}><Plus size={14} /> Fund</Button>
                <Button size="sm" variant="outline" onClick={() => open({ k: "spend", walletId: w.id })}><Minus size={14} /> Spend</Button>
                <Button size="sm" variant="outline" onClick={() => open({ k: "move", fromId: w.id })} disabled={w.balance <= 0}><ArrowLeftRight size={14} /></Button>
              </div>
            </Card>
          );
        })}
      </div>

      {edit && <EditWallet w={edit} onClose={() => setEdit(null)} sym={CURRENCIES[acc.currency].symbol} />}
      {subFor && <NewSub w={subFor} onClose={() => setSubFor(null)} />}
    </div>
  );
}

function EditWallet({ w, onClose, sym }: { w: Wallet; onClose: () => void; sym: string }) {
  const { actions } = useStore();
  const [name, setName] = useState(w.name);
  const [planned, setPlanned] = useState(w.planned);
  return (
    <Modal open onClose={onClose} title={`Edit ${w.name}`} kicker="Wallet settings">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); actions.updateWallet(w.id, { name, planned }); onClose(); }}>
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={`Planned amount (${sym})`}>
          <input className={inputCls} inputMode="numeric" value={planned.toLocaleString()} onChange={(e) => setPlanned(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />
        </Field>
        <Button type="submit" size="lg" className="w-full">Save</Button>
      </form>
    </Modal>
  );
}

function NewSub({ w, onClose }: { w: Wallet; onClose: () => void }) {
  const { actions } = useStore();
  const [name, setName] = useState("");
  const [planned, setPlanned] = useState(0);
  const left = w.planned - w.subwallets.reduce((a, s) => a + s.planned, 0);
  return (
    <Modal open onClose={onClose} title={`Sub-wallet in ${w.name}`} kicker={`${left.toLocaleString()} unassigned in this wallet`}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); actions.addSubwallet(w.id, name || "Sub-wallet", planned); onClose(); }}>
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Planned amount">
          <input className={inputCls} inputMode="numeric" value={planned ? planned.toLocaleString() : ""} onChange={(e) => setPlanned(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} />
        </Field>
        {planned > left && <p className="text-sm font-medium text-[#b25a1e]">This exceeds what&apos;s left in {w.name}.</p>}
        <Button type="submit" size="lg" className="w-full" disabled={planned > left}>Create sub-wallet</Button>
      </form>
    </Modal>
  );
}
