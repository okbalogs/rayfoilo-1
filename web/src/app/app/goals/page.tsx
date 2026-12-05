"use client";

import { Plus, Target, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { useActions } from "@/components/app/Actions";
import { PageHead } from "@/components/app/Shell";
import { StatTile } from "@/components/app/bits";
import { Button, Card, Empty, IconTile } from "@/components/ui";
import { money } from "@/lib/currency";
import { useStore } from "@/lib/store";

export default function Goals() {
  const { account: acc, actions } = useStore();
  const open = useActions();
  if (!acc) return null;
  const fmt = (n: number) => money(n, acc.currency);
  const saved = acc.goals.reduce((a, g) => a + g.saved, 0);
  const target = acc.goals.reduce((a, g) => a + g.target, 0);
  const lifestyle = acc.wallets.find((w) => /lifestyle|leisure|wants|wellbeing/i.test(w.name));

  return (
    <div>
      <PageHead kicker="Milestones, not deadlines" title="Goals">
        <Button onClick={() => open({ k: "goal" })}><Plus size={16} /> New goal</Button>
      </PageHead>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatTile tone="ink" className="col-span-2 sm:col-span-1" label="Total saved" value={fmt(saved)} sub={target ? `${Math.round((saved / target) * 100)}% of cumulative target` : "No targets yet"} />
        <StatTile label="Total target" value={fmt(target)} sub="Across all goals" />
        <StatTile label="Active goals" value={String(acc.goals.length)} sub="Currently tracking" />
      </div>

      {acc.goals.length ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {acc.goals.map((g) => {
            const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
            return (
              <Card key={g.id} className="group">
                <div className="flex items-start justify-between">
                  <IconTile icon={g.icon} color="#FFD23F" size={48} />
                  <button onClick={() => confirm(`Delete ${g.name}? Saved money returns to the Main Wallet.`) && actions.deleteGoal(g.id)} className="grid h-8 w-8 place-items-center rounded-full opacity-0 transition hover:bg-red-500/10 hover:text-red-700 group-hover:opacity-100" aria-label="Delete goal">
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="mt-4 heading text-xl">{g.name}</div>
                <div className="text-sm font-medium mt-1 text-fg-3">{g.frequency} contributions</div>
                <div className="relative mt-6 h-24 overflow-hidden rounded-2xl bg-subtle">
                  <motion.div className="absolute inset-y-0 left-0 bg-mint" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
                  <div className="relative flex h-full items-end justify-between p-4">
                    <span className="heading text-4xl tabular">{pct}%</span>
                    <span className="text-sm text-fg-2">{fmt(g.saved)} / {fmt(g.target)}</span>
                  </div>
                </div>
                <div className="mt-3 flex gap-1">
                  {[25, 50, 75, 100].map((m) => (
                    <div key={m} className={`flex-1 rounded-full py-1 text-center text-[11px] ${pct >= m ? "bg-ink-800 text-white" : "bg-subtle text-fg-3"}`}>{m}%</div>
                  ))}
                </div>
                <Button className="mt-5 w-full" variant={pct >= 100 ? "outline" : "dark"} disabled={pct >= 100} onClick={() => open({ k: "contribute", goalId: g.id })}>
                  {pct >= 100 ? "Goal reached" : "Contribute"}
                </Button>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="mt-4">
          <Empty icon={<Target size={22} />} title="No goals yet" body="Turn long-term aspirations into disciplined contributions with visual milestone tracking." action={<Button onClick={() => open({ k: "goal" })}>Create your first goal</Button>} />
        </div>
      )}

      {lifestyle && (
        <Card tone="ink" className="mt-4">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-mint">Goal acceleration tip</div>
              <p className="mt-2 max-w-2xl text-lg">
                Moving even {fmt(Math.round(lifestyle.planned * 0.1))} from <span className="text-mint">{lifestyle.name}</span> into a goal each cycle compounds faster than a big one-off deposit.
              </p>
            </div>
            {acc.goals[0] && <Button onClick={() => open({ k: "contribute", goalId: acc.goals[0].id })}>Boost {acc.goals[0].name}</Button>}
          </div>
        </Card>
      )}
    </div>
  );
}
