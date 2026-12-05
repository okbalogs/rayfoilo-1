"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { IconTile, cn } from "@/components/ui";
import { generatePlan } from "@/lib/allocation";
import { money } from "@/lib/currency";

const JOBS = ["Student", "Nurse", "Developer", "Trader"];

export function Hero() {
  return (
    <section className="bg-mint text-ink-800">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-5 pb-14 pt-8 sm:px-8 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-14 lg:pb-24">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-ink-800/[0.08] px-3 py-1.5 text-sm font-semibold">
            🇳🇬 Built for Nigerian earners
          </p>
          <h1 className="display text-[clamp(3.4rem,13vw,8.6rem)]">
            Give your money a job.
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-ink-800/80 sm:text-xl">
            RAYFOLIO splits every naira you earn into wallets with a purpose, before you spend it. Then it scores your habits, not your bank balance.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/signup" className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-ink-800 px-8 text-base font-semibold text-white transition hover:bg-ink-700">
              Build my plan, free <ArrowRight size={18} />
            </Link>
            <a href="#how" className="inline-flex h-14 items-center justify-center rounded-full px-6 text-base font-semibold underline decoration-2 underline-offset-4 hover:decoration-ink-800/40">
              See how it works
            </a>
          </div>
        </div>
        <Calculator />
      </div>
    </section>
  );
}

function Calculator() {
  const [amount, setAmount] = useState(250000);
  const [job, setJob] = useState("Nurse");
  const plan = useMemo(() => {
    let n = 0;
    return generatePlan(amount || 0, job, (prefix) => `${prefix}${n++}`);
  }, [amount, job]);
  const total = plan.reduce((a, w) => a + w.planned, 0);

  return (
    <div className="rounded-[28px] bg-white p-5 shadow-[0_24px_60px_-20px_rgba(7,43,36,0.35)] sm:p-7">
      <div className="flex items-center justify-between">
        <h2 className="heading text-xl">Try it: your plan in seconds</h2>
      </div>

      <label className="mt-5 block">
        <span className="text-sm font-semibold text-fg-2">I earn this month</span>
        <div className="mt-2 flex items-center gap-2 rounded-2xl border-2 border-ink-800/10 px-4 focus-within:border-ink-800">
          <span className="heading text-2xl text-fg-3">₦</span>
          <input
            inputMode="numeric"
            value={amount ? amount.toLocaleString() : ""}
            onChange={(e) => setAmount(Math.min(99_000_000, Number(e.target.value.replace(/[^\d]/g, "")) || 0))}
            className="h-16 w-full min-w-0 bg-transparent heading text-[2rem] tabular outline-none"
            aria-label="Monthly income in naira"
          />
        </div>
      </label>

      <div className="mt-4" role="group" aria-label="Occupation">
        <span className="text-sm font-semibold text-fg-2">I work as a</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {JOBS.map((j) => (
            <button key={j} onClick={() => setJob(j)} className={cn("h-10 rounded-full border-2 px-4 text-sm font-semibold transition", job === j ? "border-ink-800 bg-ink-800 text-white" : "border-ink-800/10 hover:border-ink-800/30")}>
              {j}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex h-3 overflow-hidden rounded-full bg-subtle" aria-hidden>
        {plan.map((w) => (
          <motion.div key={w.name} layout className="h-full border-r-2 border-white last:border-0" style={{ background: w.color, width: `${total ? (w.planned / total) * 100 : 0}%` }} transition={{ duration: 0.5 }} />
        ))}
      </div>

      <ul className="mt-4 divide-y divide-divider">
        <AnimatePresence mode="popLayout" initial={false}>
          {plan.map((w) => (
            <motion.li key={job + w.name} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 py-2.5">
              <IconTile icon={w.icon} color={w.color} size={34} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{w.name}</span>
              <span className="heading text-[17px] tabular">{money(w.planned)}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-mint-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-mint"><Check size={14} strokeWidth={3} /></span>
          {money(total)} given a job
        </span>
        <Link href="/signup" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-ink-800 px-5 text-sm font-semibold text-white">
          Use this plan <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
