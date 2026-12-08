"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Plus, RotateCw, Sparkles, Trash2, WifiOff, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bar, Button, IconTile, Logo, chipCls, cn, inputCls } from "@/components/ui";
import { BUDGET_SUGGESTIONS, uid, validatePlan } from "@/lib/allocation";
import { planWithAI, type PlanResult } from "@/lib/ai";
import { api, ApiError, type Membership } from "@/lib/api";
import { MembershipCard } from "@/components/MembershipCard";
import { PAYMENTS_SOON, startCheckout, useBillingReady } from "@/lib/billing";
import { HOME } from "@/lib/native/platform";
import { CURRENCIES, CURRENCY_CODES, money, type Currency } from "@/lib/currency";
import { PLANS } from "@/lib/plans";
import { useStore } from "@/lib/store";
import type { Account, Wallet } from "@/lib/types";

type Step = "account" | "occupation" | "business" | "budget" | "context" | "thinking" | "review" | "validate" | "plan" | "ready" | "member";
const STAGE: Record<Step, number> = { account: 1, occupation: 1, business: 1, budget: 2, context: 2, thinking: 2, review: 3, validate: 4, plan: 5, ready: 6, member: 6 };
const STAGE_NAME = ["", "Account", "AI allocation", "Plan review", "Validation", "Plan setup", "Membership"];

const ease = [0.16, 1, 0.3, 1] as const;

/** RF's first question (master AI script, section 4). More than one can be picked. */
const ACTIVITIES = ["Student", "Employed", "Government Employee", "Business Owner", "Freelancer", "Self-employed", "Trader", "Consultant", "Content Creator", "Artisan", "Retired", "Unemployed", "Other"];
const BUSINESS_EXAMPLES = ["Small chops", "Clothing", "Wigs & hair", "POS", "Supermarket", "Restaurant", "Electronics", "Importation"];

const CONTEXT_CHIPS = ["Pays rent", "Supports family", "Has children in school", "Paying off debt", "Irregular income", "Runs a generator", "Commutes daily", "Saving for something big"];

export function Onboarding({ addAccount = false }: { addAccount?: boolean }) {
  const router = useRouter();
  const { state, actions } = useStore();
  // An extra account starts from what the user already told us for their first one.
  const main = addAccount ? state.accounts[0] : undefined;
  const [step, setStep] = useState<Step>(addAccount ? "account" : "occupation");
  const [budget, setBudget] = useState<number>(0);
  const [activities, setActivities] = useState<string[]>([]);
  const [otherActivity, setOtherActivity] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [name, setName] = useState(addAccount ? "" : "Personal");
  const [kind, setKind] = useState<Account["kind"]>("Personal");
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [tier, setTier] = useState(state.plan);
  const [context, setContext] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [ai, setAi] = useState<Omit<PlanResult, "wallets"> | null>(null);

  const isBusiness = kind === "Business";
  const ownsBusiness = activities.includes("Business Owner");
  const picked = activities.map((a) => (a === "Other" ? otherActivity.trim() || "Other" : a));
  // One line for the planner and the offline blueprints (which match keywords in it).
  const occupation = (isBusiness ? [businessType.trim() && `${businessType.trim()} business`, "Business Owner"].filter(Boolean).join(", ") : picked.join(", ")).slice(0, 80);
  const afterOccupation: Step = ownsBusiness && !isBusiness && !addAccount ? "business" : "budget";

  useEffect(() => {
    if (state.hydrated && !state.user) router.replace("/signup");
  }, [state.hydrated, state.user, router]);

  useEffect(() => {
    if (step !== "thinking") return;
    let live = true;
    const minWait = new Promise((r) => setTimeout(r, 1400));
    const request = {
      budget,
      currency,
      occupation: occupation.trim() || "Custom",
      activities: picked,
      businessType: ownsBusiness || isBusiness ? businessType.trim() || undefined : undefined,
      context,
      notes: notes.trim(),
      account: { name: name.trim() || (kind === "Business" ? "Business" : "Personal"), kind },
      // The user's other accounts, so the new plan complements them instead of repeating them.
      otherAccounts: state.accounts.slice(0, 8).map((a) => ({ name: a.name, kind: a.kind, occupation: a.occupation, currency: a.currency, budget: a.budget, wallets: a.wallets.slice(0, 12).map((w) => w.name) })),
    };
    Promise.all([planWithAI(request), minWait]).then(([res]) => {
      if (!live) return;
      const { wallets: ws, ...meta } = res;
      setWallets(ws);
      setAi(meta);
      setStep("review");
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per "thinking" step with the answers so far
  }, [step]);

  const v = useMemo(() => validatePlan(budget, wallets), [budget, wallets]);
  const sym = CURRENCIES[currency].symbol;

  const [paying, setPaying] = useState(false);
  // Until Paystack is switched on, everyone starts on Junior, whatever their budget.
  const payOff = useBillingReady() === false;
  const needsPayment = !payOff && tier !== "Junior" && tier !== state.plan;

  async function finish() {
    actions.createAccount({
      name: name.trim() || (kind === "Business" ? "Business" : "Personal"),
      kind,
      currency,
      occupation: occupation.trim() || "Custom",
      budget,
      wallets,
      context,
      notes: notes.trim(),
      activities: picked,
      businessType: businessType.trim() || undefined,
    });
    // Several activities: offer a separate business profile so salary and sales don't mix.
    if (!addAccount && ownsBusiness && !isBusiness)
      actions.notify(`Running ${businessType.trim() ? `your ${businessType.trim()} business` : "a business"}? Add a Business profile from the account switcher to keep its money separate.`, "info");
    // First account: the Membership ID is the very last step (master AI script, sections 15-16).
    if (!addAccount) return setStep("ready");
    await done();
  }

  const [member, setMember] = useState<Membership | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimErr, setClaimErr] = useState("");

  async function claim() {
    setClaiming(true);
    setClaimErr("");
    try {
      setMember(await api.claimMembership());
      setStep("member");
    } catch (e) {
      setClaimErr(e instanceof ApiError ? e.message : "Couldn't reach RAYFOLIO. Try again.");
    } finally {
      setClaiming(false);
    }
  }

  async function done() {
    if (!needsPayment) return router.push("/app");
    // The account is saved; now pay for the plan on Paystack.
    setPaying(true);
    try {
      await startCheckout(tier);
    } catch (e) {
      actions.notify(`Couldn't open Paystack (${e instanceof Error ? e.message : "unknown error"}). You can upgrade any time in Settings.`, "warn");
      router.push("/app");
    }
  }

  const stage = STAGE[step];
  const back = { account: null, occupation: addAccount ? "account" : null, business: addAccount ? "account" : "occupation", budget: isBusiness && addAccount ? "business" : ownsBusiness && !addAccount ? "business" : "occupation", context: "budget", thinking: null, review: "context", validate: "review", plan: "validate", ready: null, member: null }[step] as Step | null;

  return (
    <div className="min-h-dvh bg-paper text-fg">
      <header className="pt-safe sticky top-0 z-30 border-b border-ink-800/[0.07] bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4 sm:px-6">
          {back ? (
            <button onClick={() => setStep(back)} className="-ml-2 grid h-11 w-11 place-items-center rounded-full hover:bg-ink-800/5" aria-label="Back">
              <ArrowLeft size={20} />
            </button>
          ) : (
            <Logo href={addAccount ? "/app" : HOME} />
          )}
          <div className="flex-1" />
          <span className="text-sm font-medium text-fg-3">
            Step {stage} of 6 · {STAGE_NAME[stage]}
          </span>
          {addAccount && (
            <button onClick={() => router.push("/app")} className="-mr-2 grid h-11 w-11 place-items-center rounded-full hover:bg-ink-800/5" aria-label="Cancel">
              <X size={20} />
            </button>
          )}
        </div>
        <div className="flex h-1 gap-1 px-0" aria-hidden>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <span key={n} className={cn("flex-1 transition-colors duration-500", n <= stage ? "bg-mint" : "bg-ink-800/[0.07]")} />
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-36 sm:px-6 sm:pb-24">
        <AnimatePresence mode="wait">
          {step === "account" && (
            <Panel key="account">
              <Kicker>New account</Kicker>
              <H>What is this account for?</H>
              <p className="mt-3 max-w-xl text-fg-2">RF AI plans it around this, alongside what you told us for {main ? <span className="font-semibold text-fg">{main.name}</span> : "your first account"}.</p>
              <form
                id="f-account"
                onSubmit={(e) => {
                  e.preventDefault();
                  // Start from the answers given for the first account (all still editable).
                  if (main) {
                    if (!activities.length && main.activities?.length) setActivities(main.activities);
                    if (!businessType && main.businessType) setBusinessType(main.businessType);
                    if (!context.length && main.context?.length) setContext(main.context);
                    if (!notes && main.notes) setNotes(main.notes);
                    if (currency === "NGN") setCurrency(main.currency);
                  }
                  // A business profile needs the business; a personal one starts from what they do.
                  setStep(kind === "Business" ? "business" : "occupation");
                }}
                className="mt-8 grid max-w-2xl gap-5"
              >
                <div role="group" aria-label="Account type" className="grid grid-cols-2 gap-2">
                  {(["Personal", "Business"] as const).map((k) => (
                    <button type="button" key={k} onClick={() => setKind(k)} className={cn("h-14 rounded-2xl border-2 text-base font-semibold transition", kind === k ? "border-ink-800 bg-ink-800 text-white" : "border-ink-800/10 bg-white")}>
                      {k}
                    </button>
                  ))}
                </div>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold">Account name</span>
                  <input autoFocus value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={kind === "Business" ? "e.g. Ada's Fabrics" : "e.g. Wedding fund, Side hustle"} className={inputCls} />
                </label>
              </form>
              <Footer>
                <Button size="lg" variant="dark" type="submit" form="f-account" className="w-full sm:w-auto">
                  Continue <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "budget" && (
            <Panel key="budget">
              <Kicker>{isBusiness ? "Business budget" : "Your budget"}</Kicker>
              <H>How much do you want to plan this month?</H>
              <p className="mt-3 max-w-xl text-fg-2">RF splits this amount across your wallets. It&apos;s a plan, not a bank balance, and you can change it any time.</p>
              <form
                id="f-budget"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (budget > 0) setStep("context");
                }}
                className="mt-8 sm:mt-10"
              >
                {addAccount && (
                  <div className="scrollbar-none -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
                    {CURRENCY_CODES.map((c) => (
                      <button type="button" key={c} onClick={() => setCurrency(c)} className={cn(chipCls(currency === c), "shrink-0")}>
                        {CURRENCIES[c].symbol} {c}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 rounded-[22px] border-2 border-ink-800/10 bg-white px-5 focus-within:border-ink-800">
                  <span className="heading text-4xl text-fg-3 sm:text-5xl">{sym}</span>
                  <input
                    autoFocus
                    inputMode="numeric"
                    value={budget ? budget.toLocaleString() : ""}
                    onChange={(e) => setBudget(Math.min(9_999_999_999, Number(e.target.value.replace(/[^\d]/g, "")) || 0))}
                    placeholder="0"
                    className="heading h-20 w-full min-w-0 bg-transparent text-[2.75rem] tabular outline-none placeholder:text-ink-800/15 sm:h-24 sm:text-6xl"
                    aria-label="Monthly budget"
                  />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {BUDGET_SUGGESTIONS.map((b) => (
                    <button type="button" key={b} onClick={() => setBudget(b)} className={chipCls(budget === b)}>
                      {money(b, currency)}
                    </button>
                  ))}
                </div>
              </form>
              <Footer>
                <Button size="lg" variant="dark" type="submit" form="f-budget" disabled={budget <= 0} className="w-full sm:w-auto">
                  Continue <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "occupation" && (
            <Panel key="occupation">
              {!addAccount && (
                <RfSays className="mb-8">
                    <span className="font-semibold text-fg">Welcome to RAYFOLIO{state.user?.firstName ? `, ${state.user.firstName}` : ""}! I&apos;m RF, your personal financial companion.</span> I&apos;m here to help you give your money a purpose, organise your finances and build better habits. I&apos;ll ask just a few important questions so I can create a structure that works for you.
                </RfSays>
              )}
              <Kicker>Pick all that apply</Kicker>
              <H small>To help me organise your finances properly, what best describes what you currently do?</H>
              <form
                id="f-occ"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (activities.length) setStep(afterOccupation);
                }}
                className="mt-8"
              >
                <div className="flex flex-wrap gap-2" role="group" aria-label="What you do">
                  {ACTIVITIES.map((o) => {
                    const on = activities.includes(o);
                    return (
                      <button type="button" key={o} aria-pressed={on} onClick={() => setActivities(on ? activities.filter((x) => x !== o) : [...activities, o])} className={cn(chipCls(on), "h-11 px-4")}>
                        {on && <Check size={14} strokeWidth={3} className="-ml-1 mr-1 inline" />}
                        {o}
                      </button>
                    );
                  })}
                </div>
                {activities.includes("Other") && (
                  <input autoFocus value={otherActivity} onChange={(e) => setOtherActivity(e.target.value.slice(0, 40))} placeholder="What do you do?" className={cn(inputCls, "mt-4 max-w-md")} aria-label="Other activity" />
                )}
                {activities.length > 1 && <p className="mt-4 max-w-xl text-sm text-fg-3">Got it. Different roles often mean different income and responsibilities, so I&apos;ll keep that in mind.</p>}
              </form>
              <Footer>
                <Button size="lg" variant="dark" type="submit" form="f-occ" disabled={!activities.length} className="w-full sm:w-auto">
                  Continue <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "business" && (
            <Panel key="business">
              <Kicker>{isBusiness ? "Your business" : "One more thing"}</Kicker>
              <H small>What type of business do you operate?</H>
              <p className="mt-3 max-w-xl text-fg-2">Describe it in your own words. I&apos;ll use it to suggest wallets that fit how your business actually runs.</p>
              <form
                id="f-biz"
                onSubmit={(e) => {
                  e.preventDefault();
                  setStep("budget");
                }}
                className="mt-8"
              >
                <input
                  autoFocus
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value.slice(0, 120))}
                  placeholder="e.g. Small chops business, wig and hair sales"
                  className={cn(inputCls, "max-w-2xl")}
                  aria-label="Type of business"
                />
                <div className="mt-4 flex flex-wrap gap-2">
                  {BUSINESS_EXAMPLES.map((o) => (
                    <button type="button" key={o} onClick={() => setBusinessType(o)} className={chipCls(businessType === o)}>
                      {o}
                    </button>
                  ))}
                </div>
              </form>
              <Footer>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button size="lg" variant="dark" type="submit" form="f-biz" disabled={isBusiness && !businessType.trim()} className="w-full sm:w-auto">
                    Continue <ArrowRight size={18} />
                  </Button>
                  {!isBusiness && (
                    <Button size="lg" variant="ghost" onClick={() => setStep("budget")} className="w-full sm:w-auto">
                      Skip for now
                    </Button>
                  )}
                </div>
              </Footer>
            </Panel>
          )}

          {step === "context" && (
            <Panel key="context">
              <Kicker>Optional · helps the AI</Kicker>
              <H small>Anything the AI should know?</H>
              <p className="mt-3 max-w-xl text-fg-2">Pick what applies. RF AI uses it to shape your wallets. Skip it if you like.</p>
              <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="About you">
                {CONTEXT_CHIPS.map((c) => {
                  const on = context.includes(c);
                  return (
                    <button type="button" key={c} aria-pressed={on} onClick={() => setContext(on ? context.filter((x) => x !== c) : [...context, c])} className={cn(chipCls(on), "h-11 px-4")}>
                      {on && <Check size={14} strokeWidth={3} className="-ml-1 mr-1 inline" />}
                      {c}
                    </button>
                  );
                })}
              </div>
              <label className="mt-6 block max-w-2xl">
                <span className="mb-2 block text-sm font-semibold">In your own words (optional)</span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value.slice(0, 500))}
                  rows={3}
                  placeholder="e.g. Rent is ₦80k, I send ₦30k home, and I want to buy a laptop by December."
                  className="w-full resize-none rounded-2xl border-2 border-ink-800/10 bg-white px-4 py-3 text-[15px] outline-none placeholder:text-fg-3/70 focus:border-ink-800"
                />
                <span className="mt-1 block text-xs text-fg-3">Don&apos;t include account numbers or passwords.</span>
              </label>
              <Footer>
                <Button size="lg" variant="dark" onClick={() => setStep("thinking")} className="w-full sm:w-auto">
                  <Sparkles size={18} /> Design my plan with AI
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "thinking" && (
            <Panel key="thinking" className="grid min-h-[60vh] place-items-center text-center">
              <div>
                <div className="mx-auto mb-8 flex h-24 items-end justify-center gap-2" aria-hidden>
                  {["#00E599", "#7CD9DB", "#C4F27A", "#FFD23F", "#FFAB8A"].map((c, i) => (
                    <motion.span key={c} className="w-5 rounded-t-lg" style={{ background: c }} initial={{ height: 12 }} animate={{ height: [12, 40 + i * 10, 24 + ((i * 17) % 50)] }} transition={{ duration: 1.4, delay: i * 0.12, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }} />
                  ))}
                </div>
                <Kicker>RF AI is designing your wallets</Kicker>
                <h2 className="heading mt-3 text-3xl sm:text-5xl">
                  {occupation || "Your plan"} on {money(budget, currency)}
                </h2>
                <p className="mt-3 text-fg-2">{context.length ? `Taking into account: ${context.join(", ").toLowerCase()}.` : "Balancing needs, savings and a buffer."}</p>
              </div>
            </Panel>
          )}

          {step === "review" && (
            <Panel key="review">
              <Kicker>Your plan</Kicker>
              <H small>Here&apos;s where your money goes.</H>
              <p className="mt-3 max-w-xl text-fg-2">Rename wallets and change amounts. These are plans, not cash: balances only move when you add or fund money.</p>

              {ai && (
                <div className={cn("mt-5 flex gap-3 rounded-2xl p-4", ai.source === "ai" ? "bg-ink-800 text-white" : "bg-sun/40")}>
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full", ai.source === "ai" ? "bg-mint text-ink-900" : "bg-white/70")}>
                    {ai.source === "ai" ? <Sparkles size={17} /> : <WifiOff size={17} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{ai.source === "ai" ? "Designed by RF AI" : "Offline plan"}</div>
                    <p className={cn("mt-0.5 text-sm", ai.source === "ai" ? "text-white/80" : "text-ink-800/80")}>
                      {ai.source === "ai" ? ai.summary || "Built around your occupation and what you told us." : "The AI planner isn't available right now, so this plan uses RAYFOLIO's built-in blueprint for your occupation. You can still edit everything."}
                      {ai.source === "offline" && ai.reason && <span className="mt-1 block text-xs text-ink-800/60">Reason: {ai.reason}</span>}
                    </p>
                    {ai.source === "offline" && (
                      <button onClick={() => setStep("thinking")} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-ink-800 px-4 text-sm font-semibold text-white">
                        <RotateCw size={14} /> Try AI again
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
                <Stat label="Budget" value={money(budget, currency, { compact: true })} />
                <Stat label="Allocated" value={money(v.allocated, currency, { compact: true })} tone={v.diff === 0 ? "ok" : undefined} />
                <Stat label={v.diff >= 0 ? "Left" : "Over"} value={money(Math.abs(v.diff), currency, { compact: true })} tone={v.diff === 0 ? "ok" : "warn"} />
              </div>

              <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-ink-800/[0.07]">
                {wallets.map((w) => (
                  <motion.div key={w.id} layout className="border-r-2 border-paper last:border-0" style={{ background: w.color, width: `${budget ? (w.planned / Math.max(budget, v.allocated)) * 100 : 0}%` }} transition={{ duration: 0.6, ease }} />
                ))}
              </div>

              <div className="mt-6 grid gap-3 md:grid-cols-2">
                {wallets.map((w) => (
                  <WalletEditor
                    key={w.id}
                    w={w}
                    sym={sym}
                    onChange={(nw) => setWallets((ws) => ws.map((x) => (x.id === w.id ? nw : x)))}
                    onDelete={() => setWallets((ws) => ws.filter((x) => x.id !== w.id))}
                  />
                ))}
                <button
                  onClick={() => setWallets((ws) => [...ws, { id: uid("w"), name: `New wallet ${ws.length + 1}`, icon: "wallet", color: "#9AD4FF", planned: Math.max(0, v.diff), balance: 0, subwallets: [] }])}
                  className="flex min-h-[72px] items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-ink-800/15 font-semibold text-fg-2 transition hover:border-ink-800/40 hover:text-fg"
                >
                  <Plus size={18} /> Add a wallet
                </button>
              </div>

              <div className="mt-6 grid gap-4 rounded-[22px] bg-white p-5 ring-1 ring-ink-800/[0.06] sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold">Account name</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Personal" className={inputCls} />
                </label>
                <div role="group" aria-label="Account type">
                  <span className="mb-2 block text-sm font-semibold">Account type</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(["Personal", "Business"] as const).map((k) => (
                      <button key={k} onClick={() => setKind(k)} className={cn("h-12 rounded-xl border-2 text-sm font-semibold transition", kind === k ? "border-ink-800 bg-ink-800 text-white" : "border-ink-800/10 bg-white")}>
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <Footer>
                <Button size="lg" variant="dark" onClick={() => setStep("validate")} disabled={!wallets.length} className="w-full sm:w-auto">
                  Check my plan <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "validate" && (
            <Panel key="validate" className="max-w-2xl">
              <Kicker>Plan check</Kicker>
              <H small>{v.ok ? "Every naira has a job." : "Almost there."}</H>
              <p className="mt-3 text-fg-2">We check that your plan matches your budget exactly, wallet names are unique and sub-wallets fit.</p>
              <div className="mt-8 space-y-2">
                {v.checks.map((c, i) => (
                  <motion.div key={c.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.12, ease }} className="flex items-center gap-4 rounded-2xl bg-white px-4 py-4 ring-1 ring-ink-800/[0.06] sm:px-5">
                    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold", c.ok ? "bg-mint text-ink-900" : "bg-sun text-ink-900")}>
                      {c.ok ? <Check size={17} strokeWidth={3} /> : "!"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{c.label}</div>
                      <div className="text-sm text-fg-3">{c.detail}</div>
                    </div>
                  </motion.div>
                ))}
              </div>
              {v.diff > 0 && (
                <div className="mt-5 grid gap-2 sm:flex">
                  <Button
                    variant="outline"
                    onClick={() => {
                      const total = wallets.reduce((a, w) => a + w.planned, 0) || 1;
                      let rest = v.diff;
                      setWallets(
                        wallets.map((w, i) => {
                          const add = i === wallets.length - 1 ? rest : Math.floor((v.diff * w.planned) / total);
                          rest -= add;
                          return { ...w, planned: w.planned + add };
                        }),
                      );
                    }}
                  >
                    Spread across wallets
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const buf = wallets.find((w) => /buffer|reserve/i.test(w.name));
                      if (buf) setWallets(wallets.map((w) => (w.id === buf.id ? { ...w, planned: w.planned + v.diff } : w)));
                      else setWallets([...wallets, { id: uid("w"), name: "Buffer Reserve", icon: "shield", color: "#FFD23F", planned: v.diff, balance: 0, subwallets: [] }]);
                    }}
                  >
                    Put it in a Buffer Reserve
                  </Button>
                </div>
              )}
              <Footer>
                <Button size="lg" variant="dark" disabled={!v.ok} onClick={() => setStep("plan")} className="w-full sm:w-auto">
                  Choose a plan <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "plan" && (
            <Panel key="plan">
              <Kicker>Last step</Kicker>
              <H small>Pick your plan.</H>
              <p className="mt-3 max-w-2xl text-fg-2">{payOff ? PAYMENTS_SOON : "Junior is free, no card needed. Paid plans are billed monthly through Paystack; change or cancel any time."}</p>
              <div className="mt-8 grid gap-2 sm:gap-3 md:grid-cols-2 xl:grid-cols-4">
                {PLANS.map((p) => {
                  const soon = payOff && p.tier !== "Junior" && p.tier !== state.plan;
                  const tooSmall = !soon && budget > p.capValue && !(payOff && p.tier === "Junior");
                  const on = tier === p.tier;
                  return (
                    <button
                      key={p.tier}
                      disabled={tooSmall || soon}
                      onClick={() => setTier(p.tier)}
                      aria-pressed={on}
                      className={cn("relative flex items-center gap-4 rounded-[22px] border-2 p-4 text-left transition disabled:opacity-40 sm:block sm:p-6", on ? "border-ink-800 bg-mint" : "border-transparent bg-white ring-1 ring-ink-800/[0.06] hover:ring-ink-800/20")}
                    >
                      <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 sm:absolute sm:right-5 sm:top-5", on ? "border-ink-800 bg-ink-800 text-mint" : "border-ink-800/20")}>
                        {on && <Check size={13} strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="heading block text-xl sm:text-2xl">{p.tier}</span>
                        <span className={cn("block text-sm", on ? "text-ink-800/75" : "text-fg-2")}>{p.title} · up to {p.cap}</span>
                        {tooSmall && <span className="mt-1 block text-xs font-semibold text-coral">Your budget is above this cap</span>}
                        {soon && <span className="mt-1 block text-xs font-semibold text-fg-3">Coming soon</span>}
                      </span>
                      <span className="heading shrink-0 text-xl tabular sm:mt-6 sm:block sm:text-3xl">
                        {p.price}
                        <span className={cn("text-xs font-medium", on ? "text-ink-800/70" : "text-fg-3")}> {p.per}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <Footer>
                <Button size="lg" variant="dark" onClick={finish} disabled={paying || (!payOff && budget > (PLANS.find((p) => p.tier === tier)?.capValue ?? 0))} className="w-full sm:w-auto">
                  {paying ? "Opening Paystack…" : !addAccount ? "Create my wallets" : needsPayment ? `Continue to payment · ${PLANS.find((p) => p.tier === tier)?.price}` : `Start with ${tier}`} <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}

          {step === "ready" && (
            <Panel key="ready">
              <RfSays>
                <span className="font-semibold text-fg">Excellent! Your RAYFOLIO financial space is ready.</span> Your wallets have been successfully created, and you&apos;re now set to start organising your finances. There&apos;s just one final step before we officially get started. Let&apos;s get your RAYFOLIO Membership ID!
              </RfSays>
              <div className="mt-8 grid max-w-2xl gap-3 sm:grid-cols-3">
                {wallets.slice(0, 6).map((w) => (
                  <div key={w.id} className="flex items-center gap-3 rounded-2xl border border-ink-800/10 bg-white p-3">
                    <IconTile icon={w.icon} color={w.color} size={36} />
                    <span className="min-w-0 truncate text-sm font-semibold">{w.name}</span>
                  </div>
                ))}
              </div>
              {claimErr && <p className="mt-6 text-sm font-semibold text-coral">{claimErr}</p>}
              <Footer>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button size="lg" variant="dark" onClick={claim} disabled={claiming} className="w-full sm:w-auto">
                    <Sparkles size={18} /> {claiming ? "Generating your ID…" : "Get my Membership ID"}
                  </Button>
                  {claimErr && (
                    <Button size="lg" variant="ghost" onClick={done} className="w-full sm:w-auto">
                      Later, from Membership
                    </Button>
                  )}
                </div>
              </Footer>
            </Panel>
          )}

          {step === "member" && member && (
            <Panel key="member">
              <Kicker>Membership</Kicker>
              <H small>You&apos;re officially part of RAYFOLIO!</H>
              <motion.div initial={{ opacity: 0, y: 24, rotateX: 18 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.9, ease }} className="mt-8" style={{ perspective: 900 }}>
                <MembershipCard m={member} />
              </motion.div>
              <RfSays className="mt-8">
                <span className="font-semibold text-fg">Congratulations! Your membership ID is ready</span>, and your membership card is available on your dashboard. You can view and share it anytime from your Profile/Membership section. I&apos;m RF, your personal financial companion, and I&apos;ll be here to help you every step of the way.
                <span className="mt-3 block font-semibold text-fg">Your money. Your plan. Your progress. Give Your Money A Job.</span>
              </RfSays>
              <Footer>
                <Button size="lg" variant="dark" onClick={done} disabled={paying} className="w-full sm:w-auto">
                  {paying ? "Opening Paystack…" : needsPayment ? `Continue to payment · ${PLANS.find((p) => p.tier === tier)?.price}` : "Go to my dashboard"} <ArrowRight size={18} />
                </Button>
              </Footer>
            </Panel>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

/** A message from RF, the AI companion. */
function RfSays({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex max-w-2xl gap-3 rounded-3xl bg-subtle p-5", className)}>
      <Sparkles size={20} className="mt-0.5 shrink-0 text-ink-700" />
      <p className="text-[15px] leading-relaxed text-fg-2">{children}</p>
    </div>
  );
}

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35, ease }} className={cn("pt-8 sm:pt-14", className)}>
      {children}
    </motion.section>
  );
}

const Kicker = ({ children }: { children: React.ReactNode }) => <div className="text-sm font-semibold text-mint-deep">{children}</div>;

function H({ children, small }: { children: React.ReactNode; small?: boolean }) {
  return <h1 className={cn("mt-3 max-w-3xl", small ? "heading text-[2.2rem] leading-[0.95] sm:text-6xl" : "display text-[clamp(3rem,10vw,6.5rem)]")}>{children}</h1>;
}

/** Primary action: pinned to the bottom of the screen on phones, inline on larger screens. */
function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink-800/[0.07] bg-paper/95 px-4 pb-[max(0.75rem,var(--sab))] pt-3 backdrop-blur-md sm:static sm:mt-10 sm:border-0 sm:bg-transparent sm:p-0">
      {children}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <div className={cn("rounded-2xl px-3 py-3 sm:px-5 sm:py-4", tone === "ok" ? "bg-mint" : tone === "warn" ? "bg-sun/60" : "bg-white ring-1 ring-ink-800/[0.06]")}>
      <div className="text-xs font-medium text-fg-2 sm:text-sm">{label}</div>
      <div className="heading mt-0.5 truncate text-lg tabular sm:text-3xl">{value}</div>
    </div>
  );
}

function WalletEditor({ w, sym, onChange, onDelete }: { w: Wallet; sym: string; onChange: (w: Wallet) => void; onDelete: () => void }) {
  const subTotal = w.subwallets.reduce((a, s) => a + s.planned, 0);
  const num = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;
  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-[22px] bg-white p-4 ring-1 ring-ink-800/[0.06] sm:p-5">
      <div className="flex items-center gap-3">
        <IconTile icon={w.icon} color={w.color} size={40} />
        <input value={w.name} onChange={(e) => onChange({ ...w, name: e.target.value })} className="min-w-0 flex-1 rounded-lg bg-transparent py-1 text-[17px] font-semibold outline-none focus:bg-subtle" aria-label="Wallet name" />
        <button onClick={onDelete} className="-mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg-3 transition hover:bg-red-500/10 hover:text-red-700" aria-label={`Delete ${w.name}`}>
          <Trash2 size={17} />
        </button>
      </div>
      {w.reason && <p className="mt-2 text-sm leading-snug text-fg-2">{w.reason}</p>}
      <div className="mt-3 flex items-center rounded-xl border-2 border-ink-800/10 px-3 focus-within:border-ink-800">
        <span className="font-semibold text-fg-3">{sym}</span>
        <input inputMode="numeric" value={w.planned.toLocaleString()} onChange={(e) => onChange({ ...w, planned: num(e.target.value) })} className="heading h-12 w-full min-w-0 bg-transparent pl-1.5 text-xl tabular outline-none" aria-label={`${w.name} amount`} />
      </div>
      {w.subwallets.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {w.subwallets.map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-sm">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: w.color }} />
              <input value={s.name} onChange={(e) => onChange({ ...w, subwallets: w.subwallets.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)) })} className="min-w-0 flex-1 rounded-md bg-transparent py-1.5 text-fg-2 outline-none focus:bg-subtle focus:text-fg" aria-label="Sub-wallet name" />
              <span className="text-fg-3">{sym}</span>
              <input
                inputMode="numeric"
                value={s.planned.toLocaleString()}
                onChange={(e) => onChange({ ...w, subwallets: w.subwallets.map((x) => (x.id === s.id ? { ...x, planned: num(e.target.value) } : x)) })}
                className="w-24 rounded-md bg-transparent py-1.5 text-right font-semibold tabular outline-none focus:bg-subtle"
                aria-label={`${s.name} amount`}
              />
            </div>
          ))}
          <Bar value={subTotal} max={w.planned} color={subTotal > w.planned ? "#E5484D" : w.color} className="mt-2" />
        </div>
      )}
    </motion.div>
  );
}
