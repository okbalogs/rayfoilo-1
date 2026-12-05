"use client";

import Link from "next/link";
import { ArrowDownUp, Plus } from "lucide-react";
import { useState } from "react";
import { PageHead } from "@/components/app/Shell";
import { TxRow } from "@/components/app/bits";
import { Button, Card, Field, cn } from "@/components/ui";
import { CURRENCIES, CURRENCY_CODES, convert, money, rate, type Currency } from "@/lib/currency";
import { useStore } from "@/lib/store";

const selectCls = "h-12 w-full rounded-xl border-2 border-ink-800/10 bg-white px-3 text-[15px] outline-none focus:border-ink-800";

export default function Exchange() {
  const { state, account: acc, actions } = useStore();
  const [fromId, setFromId] = useState(acc?.id ?? "");
  const [toId, setToId] = useState(state.accounts.find((a) => a.id !== acc?.id)?.id ?? "");
  const [amt, setAmt] = useState(0);
  const [calc, setCalc] = useState<{ from: Currency; to: Currency; amt: number }>({ from: "USD", to: "NGN", amt: 100 });
  if (!acc) return null;
  const from = state.accounts.find((a) => a.id === fromId);
  const to = state.accounts.find((a) => a.id === toId);
  const receive = from && to ? convert(amt, from.currency, to.currency) : 0;
  const ledger = acc.transactions.filter((t) => t.type === "exchange");

  return (
    <div>
      <PageHead kicker="Currency operations" title="Exchange" />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="heading text-xl">Inter-account transfer</div>
              <div className="text-sm text-fg-2">Move Main Wallet funds between your accounts. Zero fee.</div>
            </div>
            <span className="shrink-0 rounded-full bg-mint px-3 py-1 text-xs font-semibold">Instant</span>
          </div>
          {state.accounts.length < 2 ? (
            <div className="mt-6 rounded-2xl bg-subtle p-6 text-center sm:p-8">
              <p className="text-fg-2">You need a second account, say a USD consulting account, to exchange between.</p>
              <Link href="/new-account" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ink-800 px-5 text-sm font-medium text-white"><Plus size={16} /> Add new account</Link>
            </div>
          ) : (
            <form className="mt-6 space-y-5" onSubmit={(e) => { e.preventDefault(); actions.exchange(fromId, toId, amt); setAmt(0); }}>
              <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <Field label="From (debit)" hint={from ? `Available ${money(from.main, from.currency)}` : undefined}>
                  <select className={selectCls} value={fromId} onChange={(e) => setFromId(e.target.value)}>
                    {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
                  </select>
                </Field>
                <button type="button" onClick={() => { setFromId(toId); setToId(fromId); }} className="grid h-12 w-12 place-items-center justify-self-center rounded-full border-2 border-ink-800/10 bg-white hover:border-ink-800/40 sm:mb-6" aria-label="Swap"><ArrowDownUp size={16} /></button>
                <Field label="To (credit)" hint={to ? `Currency ${to.currency}` : undefined}>
                  <select className={selectCls} value={toId} onChange={(e) => setToId(e.target.value)}>
                    {state.accounts.filter((a) => a.id !== fromId).map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Amount">
                <div className="flex items-baseline gap-2 border-b-2 border-ink-800/10 pb-2 focus-within:border-ink-800">
                  <span className="heading text-3xl text-fg-3">{from && CURRENCIES[from.currency].symbol}</span>
                  <input inputMode="decimal" value={amt ? amt.toLocaleString() : ""} onChange={(e) => setAmt(Number(e.target.value.replace(/[^\d.]/g, "")) || 0)} placeholder="0" className="heading w-full min-w-0 bg-transparent text-5xl tabular outline-none placeholder:text-fg-3/30" aria-label="Exchange amount" />
                </div>
                {from && (
                  <div className="mt-3 flex gap-2">
                    {[0.25, 0.5, 0.75, 1].map((p) => (
                      <button type="button" key={p} onClick={() => setAmt(Math.floor(from.main * p))} className="h-9 rounded-full bg-ink-800/[0.06] px-4 text-sm font-semibold text-fg-2 hover:bg-ink-800/10">{p === 1 ? "Max" : `${p * 100}%`}</button>
                    ))}
                  </div>
                )}
              </Field>
              {from && to && (
                <div className="space-y-2 rounded-2xl bg-subtle p-4 text-sm">
                  <div className="flex justify-between"><span className="text-fg-2">Effective rate</span><span className="tabular">1 {from.currency} = {rate(from.currency, to.currency).toLocaleString(undefined, { maximumFractionDigits: 4 })} {to.currency}</span></div>
                  <div className="flex justify-between"><span className="text-fg-2">RAYFOLIO fee</span><span className="font-semibold">Free</span></div>
                  <div className="flex justify-between border-t border-ink-800/10 pt-2 font-semibold"><span>Recipient receives</span><span className="tabular">{money(receive, to.currency)}</span></div>
                </div>
              )}
              <Button type="submit" size="lg" className="w-full" disabled={!from || !to || amt <= 0 || amt > from.main}>Execute exchange</Button>
            </form>
          )}
        </Card>

        <div className="min-w-0 space-y-4">
          <Card tone="ink">
            <div className="relative z-10">
              <div className="text-sm font-medium text-mint">Multi-currency calculator</div>
              <div className="mt-5 space-y-3">
                <div className="flex gap-2">
                  <select value={calc.from} onChange={(e) => setCalc({ ...calc, from: e.target.value as Currency })} className="h-12 rounded-xl bg-white/10 px-3 text-white outline-none">
                    {CURRENCY_CODES.map((c) => <option key={c} className="text-fg">{c}</option>)}
                  </select>
                  <input inputMode="decimal" value={calc.amt || ""} onChange={(e) => setCalc({ ...calc, amt: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} className="h-12 min-w-0 flex-1 rounded-xl bg-white/10 px-4 text-right heading text-xl text-white outline-none" />
                </div>
                <div className="flex gap-2">
                  <select value={calc.to} onChange={(e) => setCalc({ ...calc, to: e.target.value as Currency })} className="h-12 rounded-xl bg-white/10 px-3 text-white outline-none">
                    {CURRENCY_CODES.map((c) => <option key={c} className="text-fg">{c}</option>)}
                  </select>
                  <div className="grid h-12 min-w-0 flex-1 place-items-end rounded-xl bg-mint/15 px-4 heading text-xl text-mint">
                    <span className="max-w-full self-center truncate">{money(convert(calc.amt, calc.from, calc.to), calc.to)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-3 text-xs text-white/60">Inverse: 1 {calc.to} = {rate(calc.to, calc.from).toLocaleString(undefined, { maximumFractionDigits: 6 })} {calc.from} · wholesale rate, 0.00% spread</div>
            </div>
          </Card>
          <Card>
            <div className="text-sm font-medium text-fg-3">Mid-market rates · per 1 USD</div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {CURRENCY_CODES.filter((c) => c !== "USD").map((c) => (
                <div key={c} className={cn("flex items-center justify-between rounded-xl bg-subtle px-3 py-2.5 text-sm")}>
                  <span><span className="text-mint-deep">{CURRENCIES[c].symbol}</span> {c}</span>
                  <span className="tabular font-medium">{rate("USD", c).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-fg-3">Indicative reference rates bundled with the app.</p>
          </Card>
        </div>
      </div>

      {ledger.length > 0 && (
        <Card className="mt-4">
          <div className="text-sm font-medium text-fg-3">Exchange activity · {acc.name}</div>
          <div className="mt-2 divide-y divide-divider">{ledger.map((t) => <TxRow key={t.id} t={t} wallets={acc.wallets} currency={acc.currency} />)}</div>
        </Card>
      )}
    </div>
  );
}
