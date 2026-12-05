"use client";

import { motion } from "motion/react";
import { useActions } from "@/components/app/Actions";
import { PageHead } from "@/components/app/Shell";
import { Button, Card, ScoreRing, cn } from "@/components/ui";
import { money } from "@/lib/currency";
import { disciplineScore, pillars, scoreBand } from "@/lib/score";
import { useStore } from "@/lib/store";

export default function Insights() {
  const { account: acc } = useStore();
  const open = useActions();
  if (!acc) return null;
  const fmt = (n: number) => money(n, acc.currency);
  const score = disciplineScore(acc);
  const ps = pillars(acc);
  const band = scoreBand(score);
  const over = acc.wallets.filter((w) => w.balance < 0);
  const low = acc.wallets.filter((w) => w.planned > 0 && w.balance > 0 && w.balance / w.planned < 0.2);
  const notices = [
    ...over.map((w) => ({ tone: "warn", t: `${w.name} is ${fmt(-w.balance)} over plan`, d: "Choose a trade-off from a wallet with room, log an exception, or adjust the plan.", cta: "Move money", fn: () => open({ k: "move" }) })),
    ...low.map((w) => ({ tone: "info", t: `${w.name} is running low`, d: `${fmt(w.balance)} left of ${fmt(w.planned)}. Pace spending, or top up deliberately.`, cta: "Fund", fn: () => open({ k: "fund", walletId: w.id }) })),
    ...(acc.main > 0 ? [{ tone: "info", t: `${fmt(acc.main)} is unassigned`, d: "Money without a job tends to wander. Fund your wallets.", cta: "Fund wallets", fn: () => open({ k: "fund" }) }] : []),
  ];

  return (
    <div>
      <PageHead kicker="Behavioural intelligence" title="Insights" />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Card tone="ink" className="">
          <div className="relative z-10 flex flex-col items-center py-4 text-center">
            <div className="text-sm font-medium text-white/60">Financial Discipline Score</div>
            <div className="my-6"><ScoreRing value={score} size={240} stroke={16} onDark /></div>
            <div className="heading text-2xl text-mint">{band.label}</div>
            <p className="mt-2 max-w-sm text-sm text-white/60">Measures habits, intentionality and plan adherence, never total wealth.</p>
          </div>
        </Card>
        <Card>
          <div className="text-sm font-medium text-fg-3">The six pillars</div>
          <div className="mt-5 space-y-5">
            {ps.map((p, i) => (
              <div key={p.key}>
                <div className="flex items-baseline justify-between">
                  <span className="font-medium"><span className="text-sm font-medium mr-2 text-fg-3">0{i + 1}</span>{p.label}</span>
                  <span className="heading tabular">{p.value}<span className="text-fg-3">/{p.max}</span></span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-subtle">
                  <motion.div className="h-full rounded-full bg-mint" initial={{ width: 0 }} animate={{ width: `${(p.value / p.max) * 100}%` }} transition={{ delay: i * 0.06, duration: 1, ease: [0.16, 1, 0.3, 1] }} />
                </div>
                <div className="mt-1 text-xs text-fg-3">{p.hint}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="text-sm font-medium text-fg-3">Proactive guidance</div>
          {notices.length ? (
            <div className="mt-4 space-y-3">
              {notices.map((n) => (
                <div key={n.t} className={cn("flex flex-wrap items-center gap-4 rounded-2xl p-4", n.tone === "warn" ? "bg-red-500/6" : "bg-subtle")}>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{n.t}</div>
                    <div className="text-sm text-fg-2">{n.d}</div>
                  </div>
                  <Button size="sm" variant={n.tone === "warn" ? "dark" : "outline"} onClick={n.fn}>{n.cta}</Button>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl bg-mint-surface p-6">
              <div className="heading text-xl">Silence is also a feature</div>
              <p className="mt-2 text-sm text-fg-2">Nothing needs your attention. When wallets are funded and executing their plan, RAYFOLIO stays quiet and lets you live your life.</p>
            </div>
          )}
        </Card>
        <Card>
          <div className="text-sm font-medium text-fg-3">Scoring architecture</div>
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-ink-800/10 p-5">
              <div className="font-semibold">The Non-Wealth Rule</div>
              <p className="mt-1 text-sm text-fg-2">A user earning ₦50,000 can achieve a higher score than someone earning ₦50,000,000. Every pillar is a ratio or a count of intentional actions.</p>
            </div>
            <div className="rounded-2xl border border-ink-800/10 p-5">
              <div className="font-semibold">Score-gaming prevention</div>
              <p className="mt-1 text-sm text-fg-2">Adding and immediately deducting money earns nothing. Only funding from your plan, logged spending, conscious reallocations and goal contributions count.</p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[["Trade-offs", acc.stats.reallocations], ["Exceptions", acc.stats.exceptions], ["Overspends", acc.stats.overspends]].map(([l, v]) => (
                <div key={l} className="rounded-2xl bg-subtle py-3">
                  <div className="heading text-2xl">{v}</div>
                  <div className="text-xs font-medium text-fg-3">{l}</div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
