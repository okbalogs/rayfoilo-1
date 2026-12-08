"use client";

import { ArrowRight, Briefcase, Info, Repeat, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PageHead } from "@/components/app/Shell";
import { StatTile } from "@/components/app/bits";
import { Button, Card, Field, chipCls, cn, inputCls } from "@/components/ui";
import { convert, CURRENCIES, money, type Currency } from "@/lib/currency";
import { disciplineScore } from "@/lib/score";
import { transferKind, useStore } from "@/lib/store";
import { position } from "@/lib/profiles";

export default function AllProfiles() {
  const { state, actions } = useStore();
  const router = useRouter();
  const accounts = state.accounts;
  const used = [...new Set(accounts.map((a) => a.currency))];
  const [display, setDisplay] = useState<Currency>(used[0] ?? "NGN");
  const fmt = (n: number) => money(n, display, { compact: n >= 10_000_000 });

  const rows = useMemo(() => accounts.map((a) => ({ a, p: position(a), score: disciplineScore(a) })), [accounts]);
  const total = rows.reduce(
    (t, { a, p }) => ({
      funds: t.funds + convert(p.funds, a.currency, display),
      income: t.income + convert(p.income, a.currency, display),
      spending: t.spending + convert(p.spending, a.currency, display),
      budget: t.budget + convert(p.budget, a.currency, display),
    }),
    { funds: 0, income: 0, spending: 0, budget: 0 },
  );

  // Transfer between profiles
  const [fromId, setFromId] = useState(accounts.find((a) => a.kind === "Business")?.id ?? accounts[0]?.id ?? "");
  const [toId, setToId] = useState(accounts.find((a) => a.id !== fromId)?.id ?? "");
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const from = accounts.find((a) => a.id === fromId);
  const to = accounts.find((a) => a.id === toId);
  const problem = !from || !to ? "Pick two profiles." : from.id === to.id ? "Pick two different profiles." : amount <= 0 ? "" : amount > from.main ? `${from.name}'s Main Wallet has ${money(from.main, from.currency)}. Move money there first.` : "";

  function transfer() {
    if (!from || !to || problem || amount <= 0) return;
    actions.transferProfiles(from.id, to.id, amount, note);
    setAmount(0);
    setNote("");
  }

  return (
    <div>
      <PageHead kicker="Your financial position" title="All Profiles">
        {used.length > 1 &&
          used.map((c) => (
            <button key={c} onClick={() => setDisplay(c)} className={chipCls(display === c)}>
              {CURRENCIES[c].symbol} {c}
            </button>
          ))}
      </PageHead>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <StatTile tone="ink" className="col-span-2 sm:col-span-1" label="Recorded funds" value={fmt(total.funds)} sub={`Across ${accounts.length} profile${accounts.length === 1 ? "" : "s"}`} />
        <StatTile label="Income recorded" value={fmt(total.income)} sub="Transfers excluded" />
        <StatTile label="Spending recorded" value={fmt(total.spending)} sub="Transfers excluded" />
        <StatTile label="Monthly plans" value={fmt(total.budget)} sub="Combined budgets" />
      </div>
      <p className="mt-3 flex items-start gap-2 text-sm text-fg-3">
        <Info size={15} className="mt-0.5 shrink-0" />
        These are the amounts you&apos;ve recorded in RAYFOLIO, not your bank balance. Each profile keeps its own records; this view only adds them up{used.length > 1 ? `, converted to ${display} at today's rate` : ""}.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ a, p, score }) => (
          <Card key={a.id} className={cn(a.id === state.activeId && "ring-2 ring-ink-800")}>
            <div className="flex items-start gap-3">
              <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", a.kind === "Business" ? "bg-[#FFD23F]" : "bg-mint")}>
                {a.kind === "Business" ? <Briefcase size={19} /> : <User size={19} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{a.name}</div>
                <div className="text-sm text-fg-3">
                  {a.kind} · {a.currency} · {a.wallets.length} wallet{a.wallets.length === 1 ? "" : "s"}
                </div>
              </div>
              <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold" title="Discipline Score">
                {score}/100
              </span>
            </div>
            <div className="heading mt-5 text-3xl tabular">{money(p.funds, a.currency)}</div>
            <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-ink-800/10 pt-3 text-sm">
              {[
                ["Income", p.income],
                ["Spent", p.spending],
                ["Plan", p.budget],
              ].map(([l, v]) => (
                <div key={l as string} className="min-w-0">
                  <dt className="text-fg-3">{l}</dt>
                  <dd className="truncate font-semibold tabular">{money(v as number, a.currency, { compact: true })}</dd>
                </div>
              ))}
            </dl>
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => {
                actions.switchAccount(a.id);
                router.push("/app");
              }}
            >
              {a.id === state.activeId ? "Open" : "Switch to"} {a.name} <ArrowRight size={15} />
            </Button>
          </Card>
        ))}
      </div>

      {accounts.length > 1 && (
        <Card className="mt-6 max-w-2xl">
          <div className="flex items-center gap-2">
            <Repeat size={18} />
            <h2 className="font-semibold">Move money between your profiles</h2>
          </div>
          <p className="mt-1 text-sm text-fg-2">
            From one profile&apos;s Main Wallet to another&apos;s. It&apos;s recorded on both sides as a transfer, so the same money is never counted as business spending and new personal income.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="From">
              <select value={fromId} onChange={(e) => setFromId(e.target.value)} className={inputCls}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({money(a.main, a.currency)} in Main)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="To">
              <select value={toId} onChange={(e) => setToId(e.target.value)} className={inputCls}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`Amount${from ? ` (${from.currency})` : ""}`}>
              <input inputMode="numeric" value={amount ? amount.toLocaleString() : ""} onChange={(e) => setAmount(Number(e.target.value.replace(/[^\d]/g, "")) || 0)} placeholder="0" className={inputCls} aria-label="Amount" />
            </Field>
            <Field label="Note (optional)">
              <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 40))} placeholder="e.g. Monthly pay" className={inputCls} />
            </Field>
          </div>
          {from && to && from.id !== to.id && (
            <p className="mt-4 text-sm text-fg-2">
              Recorded as <span className="font-semibold text-fg">{transferKind(from, to)}</span>
              {from.currency !== to.currency && amount > 0 && (
                <>
                  {" "}· {to.name} receives about <span className="font-semibold text-fg">{money(convert(amount, from.currency, to.currency), to.currency)}</span>
                </>
              )}
            </p>
          )}
          {problem && amount > 0 && <p className="mt-2 text-sm font-semibold text-coral">{problem}</p>}
          <Button variant="dark" className="mt-5 w-full sm:w-auto" disabled={!!problem || amount <= 0} onClick={transfer}>
            Move {amount > 0 && from ? money(amount, from.currency) : "money"}
          </Button>
        </Card>
      )}
    </div>
  );
}
