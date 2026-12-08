"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Bot, Sprout, Target } from "lucide-react";
import { motion } from "motion/react";
import { useActions } from "@/components/app/Actions";
import { TxRow } from "@/components/app/bits";
import { DetectedInbox, DetectionSetup } from "@/components/app/Detection";
import { MembershipStrip } from "@/components/app/MembershipStrip";
import { Bar, Button, Card, Empty, IconTile, ScoreRing, cn } from "@/components/ui";
import { money } from "@/lib/currency";
import { disciplineScore, scoreBand } from "@/lib/score";
import { useStore } from "@/lib/store";

export default function Home() {
  const { state, account: acc } = useStore();
  const open = useActions();
  if (!acc) return null;
  const fmt = (n: number) => money(n, acc.currency);
  const inWallets = acc.wallets.reduce((a, w) => a + w.balance, 0);
  const planned = acc.wallets.reduce((a, w) => a + w.planned, 0);
  const funded = acc.wallets.filter((w) => w.balance > 0).length;
  const score = disciplineScore(acc);
  const band = scoreBand(score);
  const expenses = acc.transactions.filter((t) => t.type === "expense");
  const spent = expenses.reduce((a, t) => a + t.amount, 0);
  const byWallet = acc.wallets.map((w) => ({ w, s: expenses.filter((t) => t.walletId === w.id).reduce((a, t) => a + t.amount, 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);

  const next =
    acc.main === 0 && inWallets === 0
      ? { t: "Deposit your first inflow", d: "Add money to your Main Wallet, then give every naira a job.", cta: "Add money", fn: () => open({ k: "deposit" }) }
      : acc.main > 0
        ? { t: `${fmt(acc.main)} has no job yet`, d: "Fund your approved wallets so this cash is working toward the plan.", cta: "Fund wallets", fn: () => open({ k: "fund" }) }
        : acc.wallets.some((w) => w.balance < 0)
          ? { t: "A wallet is over plan", d: "Make a conscious trade-off from a wallet with room to spare.", cta: "Move money", fn: () => open({ k: "move" }) }
          : !acc.goals.length
            ? { t: "Set your first goal", d: "An emergency fund protects every other plan you make.", cta: "Set a goal", fn: () => open({ k: "goal" }) }
            : { t: "You're on plan", d: "Log spending as it happens. When all is well, RAYFOLIO stays quiet.", cta: "Record spending", fn: () => open({ k: "spend" }) };

  return (
    <div className="space-y-3 pt-5 sm:space-y-4 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 pb-1 sm:pb-3">
        <h1 className="heading text-[2rem] leading-none sm:text-[2.75rem]">Hello, {state.user?.firstName || "there"}</h1>
        <div className="text-sm font-medium text-fg-3">{acc.occupation} plan · {fmt(acc.budget)} a month</div>
      </div>

      <DetectedInbox />
      <MembershipStrip />

      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[1.6fr_1fr]">
        {/* Balance hero */}
        <Card tone="mint" className="p-5 sm:p-8">
          <div className="text-sm font-semibold text-ink-800/70">Total funds</div>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="display mt-2 break-all text-[clamp(3rem,13vw,5.6rem)] tabular normal-case">
            {fmt(acc.main + inWallets)}
          </motion.div>
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-ink-800/15 pt-4 text-sm">
            {[
              ["Main Wallet", acc.main],
              ["In wallets", inWallets],
              ["Planned", planned],
            ].map(([l, v]) => (
              <div key={l as string} className="min-w-0">
                <dt className="text-ink-800/70">{l}</dt>
                <dd className="heading mt-0.5 truncate text-base tabular sm:text-lg">{money(v as number, acc.currency, { compact: true })}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 hidden grid-cols-4 gap-2 sm:grid">
            {[
              { l: "Add money", i: ArrowDownLeft, k: "deposit" as const },
              { l: "Spend", i: ArrowUpRight, k: "spend" as const },
              { l: "Move", i: ArrowLeftRight, k: "move" as const },
              { l: "Set goal", i: Target, k: "goal" as const },
            ].map((a, i) => (
              <button key={a.l} onClick={() => open({ k: a.k })} className={cn("flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold transition", i === 0 ? "bg-ink-800 text-white hover:bg-ink-700" : "bg-white/70 hover:bg-white")}>
                <a.i size={17} strokeWidth={2.2} /> {a.l}
              </button>
            ))}
          </div>
          {/* Phones: quick actions as round buttons, like a banking app */}
          <div className="mt-5 grid grid-cols-4 gap-2 sm:hidden">
            {[
              { l: "Add", i: ArrowDownLeft, k: "deposit" as const },
              { l: "Spend", i: ArrowUpRight, k: "spend" as const },
              { l: "Move", i: ArrowLeftRight, k: "move" as const },
              { l: "Goal", i: Target, k: "goal" as const },
            ].map((a, i) => (
              <button key={a.l} onClick={() => open({ k: a.k })} className="flex flex-col items-center gap-1.5 text-xs font-semibold">
                <span className={cn("grid h-12 w-12 place-items-center rounded-full", i === 0 ? "bg-ink-800 text-white" : "bg-white/70")}>
                  <a.i size={19} strokeWidth={2.2} />
                </span>
                {a.l}
              </button>
            ))}
          </div>
        </Card>

        {/* Score */}
        <Link href="/app/insights" className="block">
          <Card className="flex h-full items-center gap-5 xl:flex-col xl:justify-center xl:text-center">
            <div className="shrink-0 xl:my-2">
              <ScoreRing value={score} size={96} stroke={10} label={false} />
            </div>
            <div className="min-w-0 flex-1 xl:flex-none">
              <div className="text-sm font-medium text-fg-3">Discipline Score</div>
              <div className="heading text-4xl tabular">{score}<span className="text-base text-fg-3"> / 100</span></div>
              <div className={cn("text-sm font-semibold", band.tone)}>{band.label}</div>
              <div className="mt-1 text-xs text-fg-3">{funded}/{acc.wallets.length} wallets funded · {expenses.length} spends logged</div>
            </div>
            <ArrowRight size={18} className="shrink-0 text-fg-3 xl:hidden" />
          </Card>
        </Link>
      </div>

      <DetectionSetup compact />

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
        {/* Next step */}
        <Card tone="ink">
          <div className="text-sm font-medium text-mint">Next step</div>
          <div className="heading mt-2 text-2xl leading-tight">{next.t}</div>
          <p className="mt-2 text-sm text-white/70">{next.d}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="sm" onClick={next.fn}>{next.cta}</Button>
            <Link href="/app/coach" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white/80 hover:bg-white/10">
              <Bot size={15} /> Ask the coach
            </Link>
          </div>
        </Card>

        {/* Wallets */}
        <Card className="lg:col-span-2">
          <SectionHead title="Wallets" href="/app/wallets" link="Manage" />
          <p className="text-sm text-fg-3">{fmt(inWallets)} of {fmt(planned)} funded</p>
          <div className="mt-3 divide-y divide-divider sm:mt-4 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:gap-y-4 sm:divide-y-0">
            {acc.wallets.slice(0, 6).map((w) => (
              <button key={w.id} onClick={() => open({ k: w.balance < w.planned && acc.main > 0 ? "fund" : "spend", walletId: w.id })} className="flex w-full items-center gap-3 py-3 text-left sm:py-0">
                <IconTile icon={w.icon} color={w.color} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-semibold">{w.name}</span>
                    <span className={cn("shrink-0 tabular", w.balance < 0 ? "font-semibold text-red-700" : "text-fg-2")}>
                      {money(w.balance, acc.currency, { compact: true })}
                      <span className="text-fg-3"> / {money(w.planned, acc.currency, { compact: true })}</span>
                    </span>
                  </span>
                  <Bar value={w.balance} max={w.planned} color={w.color} className="mt-2" />
                </span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <SectionHead title="Spending" />
          <div className="heading mt-1 text-4xl tabular">{fmt(spent)}</div>
          <div className="text-sm text-fg-3">Total recorded spending</div>
          {byWallet.length ? (
            <>
              <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-subtle">
                {byWallet.map(({ w, s }) => (
                  <motion.div key={w.id} className="border-r-2 border-white last:border-0" style={{ background: w.color }} initial={{ width: 0 }} animate={{ width: `${(s / spent) * 100}%` }} transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }} />
                ))}
              </div>
              <div className="mt-4 space-y-2.5">
                {byWallet.slice(0, 5).map(({ w, s }) => (
                  <div key={w.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: w.color }} /><span className="truncate">{w.name}</span></span>
                    <span className="shrink-0 tabular text-fg-2">{fmt(s)} · {Math.round((s / spent) * 100)}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-5 text-sm text-fg-3">Nothing spent yet. Record a spend to see where your money goes.</p>
          )}
        </Card>

        <Card>
          <SectionHead title="Recent activity" href="/app/transactions" link="See all" />
          {acc.transactions.length ? (
            <div className="mt-1 divide-y divide-divider">
              {acc.transactions.slice(0, 5).map((t) => (
                <TxRow key={t.id} t={t} wallets={acc.wallets} currency={acc.currency} />
              ))}
            </div>
          ) : (
            <div className="mt-3">
              <Empty icon={<Sprout size={22} />} title="A clean slate" body="Add money to your Main Wallet, then fund your wallets to start tracking real spending." action={<Button size="sm" variant="dark" onClick={() => open({ k: "deposit" })}>Add money</Button>} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="heading text-xl">{title}</h2>
      {href && (
        <Link href={href} className="-mr-2 inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold hover:bg-subtle">
          {link} <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
