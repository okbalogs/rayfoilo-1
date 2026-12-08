"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, Check, Download, Globe, Layers, Lock, Minus, Plus, Target, VolumeX } from "lucide-react";
import { useState } from "react";
import { Counter, IconTile, Logo, Reveal, ScoreRing, cn } from "@/components/ui";
import { PLANS } from "@/lib/plans";
import { useBillingReady } from "@/lib/billing";

/* ============ Who it's for ============ */

export function Strip() {
  const who = ["Students", "Nurses", "Traders", "Developers", "Civil servants", "Creators", "Business owners", "Freelancers"];
  const row = [...who, ...who];
  return (
    <div className="overflow-hidden bg-ink-800 py-4 text-mint" aria-label="Built for students, nurses, traders, developers, civil servants, creators, business owners and freelancers">
      <div className="flex w-max animate-marquee" aria-hidden>
        {[...row, ...row].map((w, i) => (
          <span key={i} className="display flex items-center gap-8 px-4 text-[1.7rem] sm:text-[2.2rem]">
            {w}
            <span className="h-2 w-2 rounded-full bg-mint/50" />
          </span>
        ))}
      </div>
    </div>
  );
}

/* ============ How it works ============ */

export function How() {
  return (
    <section id="how" className="scroll-mt-16 bg-paper px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1240px]">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
          <h2 className="display text-[clamp(2.8rem,9vw,6rem)]">Three habits. One system.</h2>
          <p className="max-w-md text-lg text-fg-2 lg:justify-self-end">Run this loop every time money lands. Each turn makes the next one easier, and your score shows it.</p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <Step n="1" title="Receive money" body="Salary, side hustle or allowance lands in your Main Wallet first. Nothing gets spent until it has a job.">
            <div className="rounded-2xl bg-ink-800 p-4 text-white">
              <div className="text-sm text-fg-dim">Main Wallet</div>
              <div className="heading mt-1 text-3xl">₦<Counter to={250000} /></div>
              <div className="mt-3 inline-flex rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-ink-900">Salary · awaiting a job</div>
            </div>
          </Step>
          <Step n="2" title="Give it a job" body="Answer two questions, your budget and your work. RAYFOLIO drafts wallets that add up to exactly 100%.">
            <div className="space-y-2">
              {[
                ["home", "Rent & bills", "₦112,500", "#00E599"],
                ["bus", "Transport", "₦37,500", "#7CD9DB"],
                ["piggy", "Savings", "₦50,000", "#C4F27A"],
              ].map(([i, n, v, c]) => (
                <div key={n} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-ink-800/[0.06]">
                  <IconTile icon={i} color={c} size={30} />
                  <span className="flex-1 text-sm font-medium">{n}</span>
                  <span className="heading text-[15px]">{v}</span>
                </div>
              ))}
            </div>
          </Step>
          <Step n="3" title="Grow your score" body="Fund wallets, log spending, move money on purpose. Your Discipline Score rewards habits, never wealth.">
            <div className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-ink-800/[0.06]">
              <ScoreRing value={76} size={84} stroke={9} />
              <div>
                <div className="heading text-lg">Strong habits</div>
                <div className="text-sm text-fg-3">+4 this month</div>
              </div>
            </div>
          </Step>
        </div>
      </div>
    </section>
  );
}

function Step({ n, title, body, children }: { n: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <Reveal className="flex flex-col rounded-[24px] bg-subtle p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="heading grid h-9 w-9 place-items-center rounded-full bg-ink-800 text-white">{n}</span>
        <h3 className="heading text-2xl">{title}</h3>
      </div>
      <p className="mt-3 text-[15px] leading-relaxed text-fg-2">{body}</p>
      <div className="mt-6">{children}</div>
    </Reveal>
  );
}

/* ============ Overspend ============ */

export function Overspend() {
  const [pick, setPick] = useState(0);
  const options = [
    { t: "Make a trade-off", d: "Move ₦7,000 from Lifestyle to cover it", tag: "Best for your score" },
    { t: "Log an exception", d: "A genuine one-off. Life happens." },
    { t: "Adjust the plan", d: "Food needed more than you planned" },
  ];
  return (
    <section className="bg-white px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 className="display text-[clamp(2.8rem,9vw,6rem)]">Overspent? No guilt. Just a choice.</h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-fg-2">
            Budget apps go red and leave you feeling bad. RAYFOLIO asks one question: how do you want to handle it? Every answer is fine. Conscious ones count the most.
          </p>
        </div>
        <div className="mx-auto w-full max-w-md rounded-[28px] bg-paper p-5 ring-1 ring-ink-800/[0.06] sm:p-6">
          <div className="flex items-center gap-3">
            <IconTile icon="food" color="#FFAB8A" size={44} />
            <div>
              <div className="heading text-xl">Food is ₦7,000 over</div>
              <div className="text-sm text-fg-3">How do you want to handle it?</div>
            </div>
          </div>
          <div className="mt-5 space-y-2">
            {options.map((o, i) => (
              <button key={o.t} onClick={() => setPick(i)} className={cn("flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition", pick === i ? "border-ink-800 bg-white" : "border-transparent bg-white/60 hover:bg-white")}>
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2", pick === i ? "border-ink-800 bg-ink-800 text-white" : "border-ink-800/20")}>{pick === i && <Check size={13} strokeWidth={3} />}</span>
                <span className="flex-1">
                  <span className="block font-semibold">{o.t}</span>
                  <span className="block text-sm text-fg-3">{o.d}</span>
                </span>
                {o.tag && <span className="hidden rounded-full bg-mint px-2 py-0.5 text-[11px] font-semibold sm:inline">{o.tag}</span>}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============ Score ============ */

export function Score() {
  return (
    <section id="score" className="scroll-mt-16 bg-ink-800 px-5 py-20 text-white sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1240px]">
        <h2 className="display max-w-4xl text-[clamp(2.8rem,9vw,6rem)]">
          A score for your <span className="text-mint">habits</span>, not your balance.
        </h2>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg-dim">
          The Financial Discipline Score runs from 0 to 100. It can&apos;t be bought with a bigger salary or gamed by moving money in and out.
        </p>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {[
            { who: "Amaka, nurse", earns: "Earns ₦180,000 a month", score: 82, note: "Funds every wallet, logs her spending, trades off on purpose." },
            { who: "Tunde, executive", earns: "Earns ₦5,000,000 a month", score: 41, note: "Big balance, no plan, silent overspending." },
          ].map((p, i) => (
            <Reveal key={p.who} delay={i * 0.08}>
              <div className={cn("flex items-center gap-5 rounded-[24px] p-5 sm:gap-8 sm:p-8", i === 0 ? "bg-mint text-ink-900" : "bg-ink-700")}>
                <div className="heading shrink-0 text-[4.5rem] leading-none tabular sm:text-[6rem]">
                  <Counter to={p.score} />
                </div>
                <div>
                  <div className="heading text-xl">{p.who}</div>
                  <div className={cn("text-sm", i === 0 ? "text-ink-900/70" : "text-fg-dim")}>{p.earns}</div>
                  <p className={cn("mt-2 text-[15px]", i === 0 ? "text-ink-900/80" : "text-white/80")}>{p.note}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-4 text-sm text-fg-dim">Illustrative examples.</p>

        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-white/10 pt-10 sm:grid-cols-3 lg:grid-cols-6">
          {["Plan in place", "Wallets funded", "Spending logged", "Plan adherence", "Intentional moves", "Goal momentum"].map((p, i) => (
            <div key={p}>
              <div className="heading text-2xl text-mint">0{i + 1}</div>
              <div className="mt-1 font-medium">{p}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============ Features ============ */

export function Features() {
  const items = [
    { i: Layers, t: "Personal and business, apart", d: "Separate accounts, each with its own currency, wallets and balance." },
    { i: Globe, t: "Eight currencies", d: "NGN, USD, GBP, EUR, CAD, KES, GHS and ZAR, with zero-fee moves between your accounts." },
    { i: Target, t: "Goals without deadlines", d: "Save weekly, monthly or at milestone pace. Progress, not calendar pressure." },
    { i: VolumeX, t: "Silence is a feature", d: "When you're on plan, RAYFOLIO stays quiet. It speaks up only when it matters." },
    { i: Download, t: "Your data, exportable", d: "Every inflow, spend and move in one ledger, ready to export as CSV." },
    { i: Lock, t: "Private by default", d: "Your plan stays on your device. Nothing is shared without you." },
  ];
  return (
    <section className="bg-paper px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1240px]">
        <h2 className="display max-w-3xl text-[clamp(2.8rem,9vw,6rem)]">Everything else you&apos;d expect.</h2>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ i: I, t, d }) => (
            <Reveal key={t} className="border-t-2 border-ink-800 pt-5">
              <I size={26} strokeWidth={2.2} />
              <h3 className="heading mt-4 text-xl">{t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-fg-2">{d}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============ Pricing ============ */

export function Pricing() {
  const payOff = useBillingReady() === false;
  return (
    <section id="pricing" className="scroll-mt-16 bg-white px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1240px]">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
          <h2 className="display text-[clamp(2.8rem,9vw,6rem)]">Free to start. Grow when you do.</h2>
          <p className="max-w-md text-lg text-fg-2 lg:justify-self-end">Junior is free forever. Upgrade only when your active allocation outgrows ₦500,000.</p>
        </div>
        <div className="scrollbar-none -mx-5 mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-4">
          {PLANS.map((p, i) => {
            const hero = i === 0;
            const soon = payOff && !hero;
            return (
              <div key={p.tier} className={cn("flex w-[82%] shrink-0 snap-center flex-col rounded-[24px] p-6 md:w-auto", hero ? "bg-mint" : "bg-paper ring-1 ring-ink-800/[0.06]")}>
                <div className="flex items-center justify-between">
                  <span className="heading text-xl">{p.tier}</span>
                  {hero && <span className="rounded-full bg-ink-800 px-2.5 py-1 text-xs font-semibold text-white">Most people start here</span>}
                  {soon && <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-fg-2">Coming soon</span>}
                </div>
                <div className={cn("text-sm", hero ? "text-ink-900/70" : "text-fg-3")}>{p.title}</div>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="heading text-5xl">{p.price}</span>
                  <span className={hero ? "text-ink-900/70" : "text-fg-3"}>{p.per}</span>
                </div>
                <div className={cn("mt-1 text-sm font-medium", hero ? "text-ink-900/80" : "text-fg-2")}>Up to {p.cap} allocated</div>
                <ul className="mt-6 flex-1 space-y-2.5">
                  {p.perks.map((k) => (
                    <li key={k} className="flex gap-2.5 text-[15px]">
                      <Check size={18} strokeWidth={2.5} className="mt-0.5 shrink-0" />
                      {k}
                    </li>
                  ))}
                </ul>
                <Link href="/signup" className={cn("mt-8 grid h-12 place-items-center rounded-full text-[15px] font-semibold transition", hero ? "bg-ink-800 text-white hover:bg-ink-700" : "border-2 border-ink-800 hover:bg-ink-800 hover:text-white")}>
                  {hero ? "Start free" : soon ? "Start free on Junior" : `Choose ${p.tier}`}
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ============ FAQ ============ */

const FAQS = [
  ["Is RAYFOLIO a bank?", "No. RAYFOLIO is a planning and behaviour tool. You record inflows and spending; RAYFOLIO helps you give every naira a job and measures your discipline. Your money stays where it is."],
  ["How does it build my plan?", "You answer two questions: your monthly budget and your occupation. RAYFOLIO drafts wallets and sub-wallets suited to that work, then checks the plan matches your budget to the naira before anything goes live."],
  ["What's the difference between planned and actual money?", "Approving a plan sets how much each wallet should get. Real balances only change when you deposit, fund a wallet, move money or record spending, so your plan never inflates your cash."],
  ["Why are there no dates?", "On purpose. RAYFOLIO tracks status and contribution rhythm instead of calendars, so you focus on habits rather than deadline anxiety."],
  ["Can I game the Discipline Score?", "No. Adding and immediately removing money earns nothing. The score rewards funding from your plan, logging spending, conscious trade-offs and goal progress."],
  ["Can I manage business money too?", "Yes. Create separate accounts, each with its own currency, wallets and balance, and move money between them at zero fee."],
];

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-16 bg-paper px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto grid max-w-[1240px] gap-10 lg:grid-cols-[1fr_1.5fr]">
        <h2 className="display text-[clamp(2.8rem,9vw,6rem)]">Questions</h2>
        <div className="border-t-2 border-ink-800">
          {FAQS.map(([q, a], i) => (
            <div key={q} className="border-b border-ink-800/15">
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-5 text-left" aria-expanded={open === i}>
                <span className="heading text-lg sm:text-xl">{q}</span>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-800 text-white">{open === i ? <Minus size={16} /> : <Plus size={16} />}</span>
              </button>
              <motion.div initial={false} animate={{ height: open === i ? "auto" : 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                <p className="max-w-2xl pb-6 text-base leading-relaxed text-fg-2">{a}</p>
              </motion.div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============ CTA + Footer ============ */

export function Footer() {
  return (
    <>
      <section className="bg-mint px-5 py-20 text-ink-800 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-[1240px]">
          <h2 className="display max-w-5xl text-[clamp(3rem,11vw,8rem)]">Discipline today. Freedom tomorrow.</h2>
          <Link href="/signup" className="mt-10 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink-800 px-8 text-base font-semibold text-white transition hover:bg-ink-700 sm:w-auto">
            Give your money a job <ArrowRight size={18} />
          </Link>
        </div>
      </section>
      <footer className="bg-ink-800 px-5 pb-10 pt-14 text-white sm:px-8">
        <div className="mx-auto max-w-[1240px]">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Logo tone="white" />
              <p className="mt-4 max-w-xs text-sm text-fg-dim">Behavioural money discipline for Nigerian earners.</p>
            </div>
            {[
              ["Product", [["How it works", "#how"], ["Discipline Score", "#score"], ["Pricing", "#pricing"]]],
              ["Account", [["Create account", "/signup"], ["Log in", "/signin"], ["Dashboard", "/app"]]],
              ["Help", [["FAQ", "#faq"], ["Terms of Service", "/terms"], ["Privacy Policy", "/privacy"]]],
            ].map(([h, links]) => (
              <div key={h as string}>
                <div className="text-sm font-semibold text-fg-dim">{h as string}</div>
                <ul className="mt-3 space-y-2">
                  {(links as string[][]).map(([l, href]) => (
                    <li key={l}>
                      <Link href={href} className="text-[15px] hover:text-mint">{l}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-14 flex flex-col gap-2 border-t border-white/10 pt-6 text-sm text-fg-dim sm:flex-row sm:justify-between">
            <span>© RAYFOLIO</span>
            <span>RAYFOLIO is a planning tool, not a bank.</span>
          </div>
        </div>
      </footer>
    </>
  );
}
