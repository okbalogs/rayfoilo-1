"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Bot,
  Check,
  ChevronDown,
  Goal,
  Grid2x2,
  Home,
  Layers,
  IdCard,
  LineChart,
  ListOrdered,
  LogOut,
  Plus,
  Settings,
  Target,
  TrendingUp,
  Wallet,
  X,
  Trophy,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActionsProvider, useActions } from "@/components/app/Actions";
import { useDetectionSync } from "@/components/app/Detection";
import { Logo, ScoreRing, cn } from "@/components/ui";
import { money } from "@/lib/currency";
import { useBackLayer } from "@/lib/native/back";
import { disciplineScore } from "@/lib/score";
import { useStore } from "@/lib/store";

const NAV = [
  { href: "/app", label: "Home", icon: Home },
  { href: "/app/profiles", label: "All Profiles", icon: Layers },
  { href: "/app/wallets", label: "Wallets", icon: Wallet },
  { href: "/app/transactions", label: "Activity", icon: ListOrdered },
  { href: "/app/goals", label: "Goals", icon: Goal },
  { href: "/app/income", label: "Income", icon: TrendingUp },
  { href: "/app/exchange", label: "Exchange", icon: ArrowLeftRight },
  { href: "/app/insights", label: "Insights", icon: LineChart },
  { href: "/app/achievements", label: "Achievements", icon: Trophy },
  { href: "/app/coach", label: "AI Coach", icon: Bot },
  { href: "/app/membership", label: "Membership", icon: IdCard },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

/** The mobile build exports with trailing slashes ("/app/wallets/"); compare without them. */
const usePath = () => (usePathname() || "/").replace(/(.)\/$/, "$1");

const isOn = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

export function Shell({ children }: { children: ReactNode }) {
  const { state, account } = useStore();
  const router = useRouter();
  useDetectionSync();

  useEffect(() => {
    if (!state.hydrated) return;
    if (!state.user) router.replace("/signin");
    else if (!state.accounts.length) router.replace("/onboarding");
  }, [state.hydrated, state.user, state.accounts.length, router]);

  if (!state.hydrated || !state.user || !account) {
    // Keep {children} in the tree (pages render nothing until an account exists)
    // so Next can still validate the segment for instant navigation.
    return (
      <ActionsProvider>
        <div className="grid min-h-dvh place-items-center bg-paper">
          <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-mint border-t-transparent" />
        </div>
        {children}
      </ActionsProvider>
    );
  }

  return (
    <ActionsProvider>
      <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[248px_1fr]">
        <Sidebar />
        <div className="min-w-0">
          <TopBar />
          <main className="mx-auto max-w-[1200px] px-4 pb-32 sm:px-6 lg:px-10 lg:pb-16">{children}</main>
        </div>
        <TabBar />
      </div>
    </ActionsProvider>
  );
}

/* ---------- Desktop sidebar ---------- */

function Sidebar() {
  const { state, account } = useStore();
  const path = usePath();
  const score = disciplineScore(account);
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-ink-800/[0.07] bg-white px-4 py-5 lg:flex">
      <div className="px-2 pb-7">
        <Logo href="/app" />
      </div>
      <nav className="flex-1 space-y-0.5" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => {
          const on = isOn(path, href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition", on ? "bg-mint text-ink-900" : "text-fg-2 hover:bg-subtle hover:text-fg")}>
              <Icon size={18} strokeWidth={2.2} />
              {label}
            </Link>
          );
        })}
      </nav>
      <Link href="/app/insights" className="flex items-center gap-3 rounded-2xl bg-subtle p-3 transition hover:bg-mint-surface">
        <ScoreRing value={score} size={48} stroke={6} label={false} />
        <div>
          <div className="text-xs font-medium text-fg-3">Discipline Score</div>
          <div className="heading text-xl tabular">{score}<span className="text-sm font-medium text-fg-3"> / 100</span></div>
        </div>
      </Link>
      <div className="mt-2 px-3 text-xs font-medium text-fg-3">{state.plan} plan</div>
    </aside>
  );
}

/* ---------- Top bar ---------- */

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", h);
    return () => document.removeEventListener("pointerdown", h);
  }, [open, close]);
  return ref;
}

function TopBar() {
  const { state, account, actions } = useStore();
  const router = useRouter();
  const [menu, setMenu] = useState<"acc" | "bell" | "user" | null>(null);
  const close = () => setMenu(null);
  const ref = useOutside(menu !== null, close);
  useBackLayer(menu !== null, close);
  if (!account) return null;
  const initials = `${state.user?.firstName?.[0] ?? ""}${state.user?.lastName?.[0] ?? ""}`.toUpperCase() || "R";

  return (
    <header ref={ref} className="pt-safe sticky top-0 z-40 border-b border-ink-800/[0.07] bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-4 sm:px-6 lg:px-10">
        <Link href="/app" className="shrink-0 lg:hidden" aria-label="Home">
          <Image src="/brand/rayfolio-mark.png" alt="" width={32} height={32} className="rounded-[8px]" />
        </Link>

        <div className="relative min-w-0">
          <button onClick={() => setMenu(menu === "acc" ? null : "acc")} className="flex min-w-0 items-center gap-2 rounded-full py-1.5 pl-2 pr-2.5 transition hover:bg-ink-800/5" aria-expanded={menu === "acc"} aria-haspopup="menu">
            <span className="min-w-0 text-left leading-tight">
              <span className="block truncate text-[15px] font-semibold">{account.name}</span>
              <span className="block text-xs text-fg-3">{account.kind} · {account.currency}</span>
            </span>
            <ChevronDown size={16} className="shrink-0 text-fg-3" />
          </button>
          {menu === "acc" && (
            <Pop className="left-0 w-[min(18rem,calc(100vw-2rem))]">
              <div className="px-3 pb-2 pt-1 text-xs font-semibold text-fg-3">Switch account</div>
              {state.accounts.map((a) => (
                <button key={a.id} onClick={() => { actions.switchAccount(a.id); close(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{a.name}</span>
                    <span className="text-xs text-fg-3">{a.kind} · {a.currency} · {money(a.main + a.wallets.reduce((s, w) => s + w.balance, 0), a.currency, { compact: true })}</span>
                  </span>
                  {a.id === account.id && <Check size={18} className="text-mint-deep" />}
                </button>
              ))}
              {state.accounts.length > 1 && (
                <Link href="/app/profiles" onClick={close} className="mt-1 flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold hover:bg-subtle">
                  <Layers size={16} /> All profiles
                </Link>
              )}
              <Link href="/new-account" onClick={close} className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold hover:bg-subtle">
                <Plus size={16} /> Add account
              </Link>
            </Pop>
          )}
        </div>

        <div className="flex-1" />

        <div className="relative">
          <button onClick={() => setMenu(menu === "bell" ? null : "bell")} className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-ink-800/5" aria-label={`Notifications${state.notices.length ? ` (${state.notices.length})` : ""}`}>
            <Bell size={20} />
            {state.notices.length > 0 && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-paper" />}
          </button>
          {menu === "bell" && (
            <Pop className="-right-12 w-[min(20rem,calc(100vw-2rem))] sm:right-0">
              <div className="flex items-center justify-between px-3 pb-2 pt-1">
                <span className="text-xs font-semibold text-fg-3">Notifications</span>
                {state.notices.length > 0 && <button onClick={actions.dismissNotices} className="text-xs font-semibold underline">Clear all</button>}
              </div>
              {state.notices.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-fg-3">You&apos;re all caught up.</p>
              ) : (
                <div className="max-h-80 space-y-1 overflow-y-auto">
                  {state.notices.map((n) => (
                    <div key={n.id} className="flex gap-3 rounded-xl px-3 py-2.5 text-sm">
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.tone === "success" ? "bg-mint" : n.tone === "warn" ? "bg-coral" : "bg-teal")} />
                      {n.text}
                    </div>
                  ))}
                </div>
              )}
            </Pop>
          )}
        </div>

        <div className="relative">
          <button onClick={() => setMenu(menu === "user" ? null : "user")} className="heading grid h-10 w-10 place-items-center rounded-full bg-ink-800 text-sm text-white" aria-label="Your profile">
            {initials}
          </button>
          {menu === "user" && (
            <Pop className="right-0 w-64">
              <div className="px-3 pb-3 pt-1">
                <div className="font-semibold">{state.user?.firstName} {state.user?.lastName}</div>
                <div className="truncate text-xs text-fg-3">{state.user?.email}</div>
              </div>
              <Link href="/app/settings" onClick={close} className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium hover:bg-subtle"><Settings size={16} /> Settings & plan</Link>
              <Link href="/new-account" onClick={close} className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium hover:bg-subtle"><Bot size={16} /> Recalibrate with AI</Link>
              <button onClick={() => { actions.signOut(); router.push("/signin"); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium text-red-700 hover:bg-red-500/5"><LogOut size={16} /> Sign out</button>
            </Pop>
          )}
        </div>
      </div>
    </header>
  );
}

function Pop({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div role="menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }} className={cn("absolute top-[calc(100%+6px)] z-50 rounded-2xl bg-white p-2 shadow-[0_12px_40px_-12px_rgba(7,43,36,0.3)] ring-1 ring-ink-800/[0.08]", className)}>
      {children}
    </motion.div>
  );
}

/* ---------- Mobile tab bar ---------- */

const ACTIONS = [
  { l: "Add money", d: "Record an inflow", i: ArrowDownLeft, k: "deposit" as const, c: "bg-mint" },
  { l: "Record spending", d: "Deduct from a wallet", i: ArrowUpRight, k: "spend" as const, c: "bg-[#FFAB8A]" },
  { l: "Move money", d: "Between wallets", i: ArrowLeftRight, k: "move" as const, c: "bg-[#7CD9DB]" },
  { l: "Fund a wallet", d: "From Main Wallet", i: Wallet, k: "fund" as const, c: "bg-[#C4F27A]" },
  { l: "Set a goal", d: "A milestone to hit", i: Target, k: "goal" as const, c: "bg-sun" },
  { l: "New wallet", d: "Give money a new job", i: Plus, k: "wallet" as const, c: "bg-[#9AD4FF]" },
];

function TabBar() {
  const path = usePath();
  const open = useActions();
  const [sheet, setSheet] = useState<{ kind: "actions" | "more"; path: string } | null>(null);
  // Close the sheet whenever the route changes.
  const shown = sheet && sheet.path === path ? sheet.kind : null;
  const show = (kind: "actions" | "more") => setSheet({ kind, path });
  const hide = () => setSheet(null);
  useBackLayer(shown !== null, hide);

  const tab = (href: string, label: string, Icon: typeof Home) => {
    const on = isOn(path, href);
    return (
      <Link href={href} aria-current={on ? "page" : undefined} className={cn("flex flex-1 flex-col items-center gap-1 pt-2.5 text-[11px] font-semibold", on ? "text-ink-900" : "text-fg-3")}>
        <span className={cn("grid h-8 w-14 place-items-center rounded-full transition", on && "bg-mint")}>
          <Icon size={20} strokeWidth={2.2} />
        </span>
        {label}
      </Link>
    );
  };
  const moreOn = NAV.slice(3).some((n) => path.startsWith(n.href));

  return (
    <>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-ink-800/[0.08] bg-white lg:hidden" aria-label="Quick">
        <div className="mx-auto flex h-[68px] max-w-lg items-stretch px-2">
          {tab("/app", "Home", Home)}
          {tab("/app/wallets", "Wallets", Wallet)}
          <div className="flex flex-1 justify-center">
            <button onClick={() => show("actions")} className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-ink-800 text-white shadow-lg shadow-ink-800/30 transition active:scale-95" aria-label="New action">
              <Plus size={26} strokeWidth={2.4} />
            </button>
          </div>
          {tab("/app/transactions", "Activity", ListOrdered)}
          <button onClick={() => show("more")} className={cn("flex flex-1 flex-col items-center gap-1 pt-2.5 text-[11px] font-semibold", moreOn ? "text-ink-900" : "text-fg-3")}>
            <span className={cn("grid h-8 w-14 place-items-center rounded-full", moreOn && "bg-mint")}>
              <Grid2x2 size={20} strokeWidth={2.2} />
            </span>
            More
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {shown && (
          <motion.div className="fixed inset-0 z-[60] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-ink-950/50" onClick={hide} />
            <motion.div role="dialog" aria-modal="true" aria-label={shown === "actions" ? "New action" : "More"} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }} className="pb-safe absolute inset-x-0 bottom-0 rounded-t-[28px] bg-paper px-4 pt-3">
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink-800/15" />
              <div className="flex items-center justify-between px-1 pb-3">
                <h2 className="heading text-2xl">{shown === "actions" ? "What do you want to do?" : "More"}</h2>
                <button onClick={hide} className="grid h-10 w-10 place-items-center rounded-full bg-ink-800/[0.06]" aria-label="Close"><X size={18} /></button>
              </div>
              {shown === "actions" ? (
                <div className="grid grid-cols-2 gap-2 pb-5">
                  {ACTIONS.map((a) => (
                    <button key={a.l} onClick={() => { hide(); open({ k: a.k }); }} className="flex flex-col items-start gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-ink-800/[0.06] active:scale-[0.98]">
                      <span className={cn("grid h-10 w-10 place-items-center rounded-xl text-ink-900", a.c)}><a.i size={20} strokeWidth={2.2} /></span>
                      <span>
                        <span className="block font-semibold">{a.l}</span>
                        <span className="block text-xs text-fg-3">{a.d}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 pb-5">
                  {NAV.slice(3).map(({ href, label, icon: Icon }) => (
                    <Link key={href} href={href} onClick={hide} className={cn("flex flex-col items-center gap-2 rounded-2xl p-4 text-center text-sm font-semibold ring-1 ring-ink-800/[0.06]", isOn(path, href) ? "bg-mint" : "bg-white")}>
                      <Icon size={22} strokeWidth={2.2} />
                      {label}
                    </Link>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function PageHead({ kicker, title, children }: { kicker: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 pb-6 pt-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:pt-10">
      <div>
        <div className="text-sm font-medium text-fg-3">{kicker}</div>
        <h1 className="heading mt-1 text-[2.1rem] leading-none sm:text-[2.75rem]">{title}</h1>
      </div>
      {children && <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0">{children}</div>}
    </div>
  );
}
