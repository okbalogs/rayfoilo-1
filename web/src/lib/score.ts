import type { Account } from "./types";

export type Pillar = { key: string; label: string; value: number; max: number; hint: string };

/*
 * Financial Discipline Score (0–100).
 * Measures behaviour, never wealth (the "Non-Wealth Rule"): every pillar is a
 * ratio or a count of intentional actions, so a ₦50k earner can outscore a
 * ₦50m earner. Adding and deducting the same money earns nothing because only
 * funding from the plan, logging spending, and conscious moves count.
 */
export function pillars(acc: Account): Pillar[] {
  const wallets = acc.wallets;
  const funded = wallets.filter((w) => w.balance > 0 || w.subwallets.some((s) => s.balance > 0)).length;
  const fundedRatio = wallets.length ? funded / wallets.length : 0;

  const tx = acc.transactions;
  const expenses = tx.filter((t) => t.type === "expense");
  const tagged = expenses.filter((t) => t.walletId).length;
  const logRatio = expenses.length ? tagged / expenses.length : 0;
  const logVolume = Math.min(1, expenses.length / 10);

  const over = wallets.filter((w) => w.balance < 0).length;
  // Adherence only counts once there's real activity to adhere with.
  const active = funded > 0 || expenses.length > 0;
  const adherence = active && wallets.length ? 1 - over / wallets.length : 0;
  const overspendPenalty = Math.min(1, acc.stats.overspends * 0.15);

  const intent = Math.min(1, (acc.stats.reallocations * 2 + acc.stats.planAdjusts + acc.stats.exceptions) / 6);

  const goalsActive = acc.goals.filter((g) => g.saved > 0).length;
  const goalScore = acc.goals.length ? Math.min(1, goalsActive / acc.goals.length + 0.2) : 0;

  return [
    { key: "plan", label: "Plan in place", value: wallets.length ? 15 : 0, max: 15, hint: "An approved, validated allocation plan." },
    { key: "fund", label: "Wallets funded", value: Math.round(fundedRatio * 20), max: 20, hint: "Give deposits a job by funding each wallet." },
    { key: "log", label: "Spending logged", value: Math.round((logRatio * 0.5 + logVolume * 0.5) * 20), max: 20, hint: "Record expenses against a wallet." },
    { key: "adhere", label: "Plan adherence", value: Math.round(Math.max(0, adherence - overspendPenalty) * 20), max: 20, hint: "Stay inside wallet limits." },
    { key: "intent", label: "Intentional moves", value: Math.round(intent * 15), max: 15, hint: "Reallocate consciously instead of overspending." },
    { key: "goals", label: "Goal momentum", value: Math.round(goalScore * 10), max: 10, hint: "Contribute to at least one goal." },
  ];
}

export function disciplineScore(acc: Account | undefined) {
  if (!acc) return 0;
  return Math.min(100, pillars(acc).reduce((a, p) => a + p.value, 0));
}

export function scoreBand(score: number) {
  if (score >= 85) return { label: "Elite discipline", tone: "text-mint-deep" };
  if (score >= 70) return { label: "Strong habits", tone: "text-mint-deep" };
  if (score >= 45) return { label: "Building momentum", tone: "text-teal-dark" };
  if (score >= 20) return { label: "Getting started", tone: "text-[#b25a1e]" };
  return { label: "Just planted", tone: "text-fg-3" };
}
