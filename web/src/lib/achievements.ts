import type { Account, Transaction } from "./types";
import { disciplineScore } from "./score.ts";

/*
 * Achievements, awards, the 30-Day Journey, plan challenges and Monthly Wrapped.
 * Everything here is worked out from the member's own records: what they recorded,
 * funded, saved and stayed within. Nothing is earned by paying, and no amount of
 * money is needed: every rule is a count, a ratio or a streak (the Non-Wealth Rule).
 * Only dated records (newer ones carry `at`) count for streaks, days and months.
 */

const DAY = 86_400_000;

/** Local calendar day, e.g. "2026-12-07". */
export const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Local month, e.g. "2026-12". */
export const monthKey = (ms: number) => dayKey(ms).slice(0, 7);
const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const addDays = (ms: number, n: number) => {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
};

/** A deliberate money action: recording income or spending, funding, moving, saving. Transfers and exchanges don't count. */
const DISCIPLINE = new Set(["inflow", "expense", "fund", "move", "goal"]);
const deliberate = (t: Transaction) => !t.system && DISCIPLINE.has(t.type) && (t.type !== "expense" || !!t.walletId);

/** The days (local) on which the member did at least one deliberate money action. */
export function activeDays(acc: Account): Set<string> {
  const days = new Set<string>();
  for (const t of acc.transactions) if (t.at && deliberate(t)) days.add(dayKey(t.at));
  return days;
}

/** Days in a row with activity, ending today (or yesterday, so the streak isn't lost before today's entry). */
export function currentStreak(days: Set<string>, now = Date.now()) {
  let d = startOfDay(now);
  if (!days.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(dayKey(d))) {
    n += 1;
    d = addDays(d, -1);
  }
  return n;
}

export function longestStreak(days: Set<string>) {
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const k of sorted) {
    run = prev && dayKey(addDays(new Date(`${prev}T12:00:00`).getTime(), 1)) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

/* ───────────── Monthly figures ───────────── */

export type MonthStats = {
  month: string;
  income: number;
  spending: number;
  saved: number;
  funded: number;
  expenses: number;
  logged: number;
  overspends: number;
  moves: number;
  activeDays: number;
  longestStreak: number;
  topWallet: { name: string; amount: number } | null;
};

export function monthStats(acc: Account, month: string): MonthStats {
  const tx = acc.transactions.filter((t) => t.at && monthKey(t.at) === month);
  const sum = (type: string) => tx.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const expenses = tx.filter((t) => t.type === "expense");
  const byWallet = new Map<string, number>();
  for (const e of expenses) if (e.walletId) byWallet.set(e.walletId, (byWallet.get(e.walletId) ?? 0) + e.amount);
  const top = [...byWallet.entries()].sort((a, b) => b[1] - a[1])[0];
  const walletName = (id: string) => [...acc.wallets, ...(acc.archived ?? [])].find((w) => w.id === id)?.name ?? "A wallet";
  const days = new Set(tx.filter(deliberate).map((t) => dayKey(t.at!)));
  return {
    month,
    income: sum("inflow"),
    spending: sum("expense"),
    saved: sum("goal"),
    funded: sum("fund"),
    expenses: expenses.length,
    logged: expenses.filter((e) => e.walletId).length,
    overspends: expenses.filter((e) => e.status === "Overspend").length,
    moves: tx.filter((t) => t.type === "move" && !t.system).length,
    activeDays: days.size,
    longestStreak: longestStreak(days),
    topWallet: top ? { name: walletName(top[0]), amount: top[1] } : null,
  };
}

/** Months that have dated records, newest first. */
export function recordedMonths(acc: Account) {
  return [...new Set(acc.transactions.filter((t) => t.at).map((t) => monthKey(t.at!)))].sort().reverse();
}

export const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/* ───────────── Awards (monthly, against the member's own record) ───────────── */

export type Award = { key: string; name: string; earned: boolean; why: string; how: string };

export function monthAwards(acc: Account, month: string): Award[] {
  const m = monthStats(acc, month);
  const p = monthStats(acc, prevMonth(month));
  const saveRate = m.income > 0 ? m.saved / m.income : 0;
  return [
    {
      key: "consistent",
      name: "Most Consistent",
      earned: m.activeDays >= 20,
      why: `Active on ${m.activeDays} day${m.activeDays === 1 ? "" : "s"} this month.`,
      how: "Record or plan money on at least 20 days in the month.",
    },
    {
      key: "comeback",
      name: "Best Comeback",
      earned: p.overspends > 0 && m.overspends === 0 && m.expenses >= 5,
      why: p.overspends > 0 ? `${p.overspends} overspend${p.overspends === 1 ? "" : "s"} last month, ${m.overspends} this month.` : "No overspends last month to come back from.",
      how: "After a month with an overspend, log at least 5 expenses with none over a wallet's limit.",
    },
    {
      key: "savings",
      name: "Savings Discipline",
      earned: m.income > 0 && saveRate >= 0.1,
      why: m.income > 0 ? `${Math.round(saveRate * 100)}% of recorded income went to goals.` : "No income recorded this month.",
      how: "Put at least 10% of the month's recorded income toward your goals.",
    },
    {
      key: "improved",
      name: "Most Improved Habits",
      earned: m.logged >= 10 && m.logged > p.logged && m.overspends <= p.overspends,
      why: `${m.logged} expenses logged to a wallet (last month ${p.logged}).`,
      how: "Log at least 10 expenses to a wallet, more than last month, without more overspends.",
    },
    {
      key: "planner",
      name: "Outstanding Planner",
      earned: m.expenses >= 5 && m.logged === m.expenses && m.overspends === 0 && m.funded > 0,
      why: m.expenses ? `${m.logged}/${m.expenses} expenses logged, ${m.overspends} overspend${m.overspends === 1 ? "" : "s"}.` : "No spending recorded this month.",
      how: "Fund your wallets, log every expense (at least 5) to a wallet and stay inside every limit.",
    },
  ];
}

/* ───────────── Milestones and trophies ───────────── */

export type Badge = { key: string; name: string; group: "Planning" | "Savings" | "Consistency" | "Discipline"; desc: string; earned: boolean; progress: number; detail: string };

const ratio = (n: number, of: number) => (of <= 0 ? 0 : Math.min(1, n / of));

export function badges(acc: Account, now = Date.now()): Badge[] {
  const tx = acc.transactions;
  const expenses = tx.filter((t) => t.type === "expense");
  const logged = expenses.filter((e) => e.walletId).length;
  const income = tx.filter((t) => t.type === "inflow").reduce((s, t) => s + t.amount, 0);
  const saved = tx.filter((t) => t.type === "goal").reduce((s, t) => s + t.amount, 0);
  const funded = acc.wallets.filter((w) => w.balance > 0 || w.subwallets.some((s) => s.balance > 0)).length;
  const days = activeDays(acc);
  const best = longestStreak(days);
  const score = disciplineScore(acc);
  const goalsDone = acc.goals.filter((g) => g.target > 0 && g.saved >= g.target).length;
  const cleanMonths = recordedMonths(acc).filter((m) => {
    const s = monthStats(acc, m);
    return s.expenses >= 5 && s.overspends === 0;
  }).length;
  const journey = journeyProgress(acc, now);
  const b = (key: string, name: string, group: Badge["group"], desc: string, progress: number, detail: string): Badge => ({ key, name, group, desc, earned: progress >= 1, progress: Math.min(1, progress), detail });
  return [
    b("plan", "Plan in Place", "Planning", "Approve an allocation plan with wallets.", acc.wallets.length ? 1 : 0, `${acc.wallets.length} wallets`),
    b("funded", "Every Wallet Funded", "Planning", "Give every wallet in your plan some money.", ratio(funded, acc.wallets.length || 1), `${funded}/${acc.wallets.length} funded`),
    b("tradeoff", "Conscious Trade-off", "Planning", "Reallocate between wallets on purpose instead of overspending.", ratio(acc.stats.reallocations, 1), `${acc.stats.reallocations} reallocations`),
    b("first-save", "First Step Saved", "Savings", "Make your first contribution to a goal.", ratio(saved > 0 ? 1 : 0, 1), saved > 0 ? "Done" : "No contributions yet"),
    b("save10", "Ten Percent Saver", "Savings", "Put 10% of all recorded income toward goals.", income > 0 ? ratio(saved / income, 0.1) : 0, income > 0 ? `${Math.round((saved / income) * 100)}% saved` : "No income recorded"),
    b("save20", "Twenty Percent Saver", "Savings", "Put 20% of all recorded income toward goals.", income > 0 ? ratio(saved / income, 0.2) : 0, income > 0 ? `${Math.round((saved / income) * 100)}% saved` : "No income recorded"),
    b("goal-done", "Goal Reached", "Savings", "Fully fund one of your goals.", ratio(goalsDone, 1), `${goalsDone} reached`),
    b("streak7", "7-Day Streak", "Consistency", "Record or plan money 7 days in a row.", ratio(best, 7), `Best streak ${best} day${best === 1 ? "" : "s"}`),
    b("streak30", "30-Day Streak", "Consistency", "Record or plan money 30 days in a row.", ratio(best, 30), `Best streak ${best} day${best === 1 ? "" : "s"}`),
    b("log50", "Faithful Recorder", "Consistency", "Log 50 expenses to a wallet.", ratio(logged, 50), `${logged}/50 logged`),
    b("journey", "Journey Graduate", "Consistency", "Finish the 30-Day Money Discipline Journey with 21 active days.", journey ? ratio(journey.done, 21) : 0, journey ? `${journey.done}/21 days` : "Not started"),
    b("clean", "Clean Month", "Discipline", "A month with at least 5 expenses and no overspend.", ratio(cleanMonths, 1), `${cleanMonths} clean month${cleanMonths === 1 ? "" : "s"}`),
    b("score70", "Strong Habits", "Discipline", "Reach a Discipline Score of 70.", ratio(score, 70), `Score ${score}`),
    b("score85", "Elite Discipline", "Discipline", "Reach a Discipline Score of 85.", ratio(score, 85), `Score ${score}`),
  ];
}

/* ───────────── 30-Day Money Discipline Journey ───────────── */

export const JOURNEY_DAYS: { title: string; task: string }[] = [
  { title: "Know your number", task: "Record the income you actually received most recently." },
  { title: "Give money a job", task: "Fund at least one wallet from your Main Wallet." },
  { title: "Track one spend", task: "Log today's spending against the wallet it came from." },
  { title: "Essentials first", task: "Check your essentials wallet has enough for the month." },
  { title: "Name a goal", task: "Create or review one savings goal." },
  { title: "Pay yourself", task: "Put something, however small, toward a goal." },
  { title: "Week one review", task: "Open Insights and look at where money went this week." },
  { title: "Small leaks", task: "Log every small spend today, even snacks and transport." },
  { title: "Trade-off, not overspend", task: "If a wallet is short, move money on purpose instead of overspending." },
  { title: "Emergency buffer", task: "Add to your emergency or reserve wallet." },
  { title: "Ask RF", task: "Ask the AI Coach one question about your plan." },
  { title: "Needs vs wants", task: "Log spending and tag it to the right wallet." },
  { title: "Plan the week", task: "Fund the wallets you'll spend from this week." },
  { title: "Two-week check", task: "Look at your Discipline Score and its lowest pillar." },
  { title: "No-spend hour", task: "Record what you didn't buy today by keeping your wallets as they are." },
  { title: "Income day habit", task: "When money comes in, record it and fund your plan the same day." },
  { title: "Review subscriptions", task: "Log any subscription you paid and decide if it stays." },
  { title: "Goal momentum", task: "Contribute to a goal again." },
  { title: "Stay inside limits", task: "Log spending and keep every wallet above zero." },
  { title: "Adjust the plan", task: "Change a wallet's planned amount if it doesn't fit your life." },
  { title: "Week three review", task: "Check Activity for anything you forgot to record." },
  { title: "Reserve again", task: "Top up your reserve or emergency wallet." },
  { title: "Track every naira", task: "Log every expense today against a wallet." },
  { title: "Celebrate progress", task: "Look at your achievements and pick the next one." },
  { title: "Money conversation", task: "Ask RF how to reach a goal faster." },
  { title: "Fund your future", task: "Put money toward your biggest goal." },
  { title: "Clean day", task: "Spend only from funded wallets today." },
  { title: "Plan next month", task: "Fund next month's essentials first." },
  { title: "Reflect", task: "Open Monthly Wrapped and read your month." },
  { title: "Graduate", task: "Record today's money and keep the habit going." },
];

export type JourneyDay = { day: number; key: string; title: string; task: string; state: "done" | "missed" | "today" | "upcoming" };

/** Progress through the 30-day journey: a day counts when the member did a deliberate money action on it. */
export function journeyProgress(acc: Account, now = Date.now()) {
  if (!acc.journey) return null;
  const start = startOfDay(acc.journey.startedAt);
  const todayKey = dayKey(now);
  const active = activeDays(acc);
  const list: JourneyDay[] = JOURNEY_DAYS.map((d, i) => {
    const key = dayKey(addDays(start, i));
    const did = active.has(key);
    const state = did ? "done" : key === todayKey ? "today" : key < todayKey ? "missed" : "upcoming";
    return { day: i + 1, key, ...d, state };
  });
  const done = list.filter((d) => d.state === "done").length;
  const elapsed = list.filter((d) => d.key <= todayKey).length;
  const finished = elapsed >= 30;
  return { days: list, done, elapsed, finished, graduated: done >= 21, today: list.find((d) => d.key === todayKey) ?? null };
}

/* ───────────── Plan challenges ───────────── */

export type ChallengeGoal = { label: string; value: number; target: number; unit: string };
export const CHALLENGES = {
  mastermind: { name: "Financial Mastermind Challenge", tier: "Manager", days: 90, blurb: "Ninety days of running your money like a strategist: steady records, a real savings rate and no overspends." },
  legacy: { name: "Legacy Circle Challenge", tier: "Partner", days: 365, blurb: "A year-long commitment to the habits that build lasting wealth: consistency, saving and planning ahead." },
} as const;

export function challengeProgress(acc: Account, now = Date.now()) {
  const c = acc.challenge;
  if (!c) return null;
  const spec = CHALLENGES[c.kind];
  const from = startOfDay(c.startedAt);
  const end = addDays(from, spec.days);
  const tx = acc.transactions.filter((t) => t.at && t.at >= from && t.at < end);
  const days = new Set(tx.filter(deliberate).map((t) => dayKey(t.at!)));
  const income = tx.filter((t) => t.type === "inflow").reduce((s, t) => s + t.amount, 0);
  const saved = tx.filter((t) => t.type === "goal").reduce((s, t) => s + t.amount, 0);
  const expenses = tx.filter((t) => t.type === "expense");
  const overspends = expenses.filter((e) => e.status === "Overspend").length;
  const rate = income > 0 ? Math.round((saved / income) * 100) : 0;
  const elapsed = Math.min(spec.days, Math.max(0, Math.floor((startOfDay(now) - from) / DAY) + 1));
  const activeTarget = c.kind === "mastermind" ? 60 : 240;
  const saveTarget = c.kind === "mastermind" ? 15 : 20;
  const goals: ChallengeGoal[] = [
    { label: "Active days", value: days.size, target: activeTarget, unit: "days" },
    { label: "Savings rate", value: rate, target: saveTarget, unit: "%" },
    { label: "Expenses logged to a wallet", value: expenses.filter((e) => e.walletId).length, target: c.kind === "mastermind" ? 45 : 180, unit: "" },
  ];
  const met = goals.every((g) => g.value >= g.target) && overspends <= (c.kind === "mastermind" ? 0 : 2);
  return { ...spec, kind: c.kind, goals, overspends, overspendLimit: c.kind === "mastermind" ? 0 : 2, elapsed, ended: elapsed >= spec.days || now >= end, met };
}

/* ───────────── Score tips ───────────── */

export { pillars } from "./score.ts";
