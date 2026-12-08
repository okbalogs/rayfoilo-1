import { money } from "./currency";
import { disciplineScore, pillars } from "./score";
import type { Account } from "./types";

/*
 * Built-in behavioural guidance engine — runs fully offline, the same role the
 * original server's fallback played when no AI key was configured.
 */
export function coachReply(input: string, acc: Account | undefined, firstName = "there"): string {
  if (!acc) return "Create an account first and I'll coach you on it.";
  const q = input.toLowerCase();
  const cur = acc.currency;
  const m = (n: number) => money(n, cur);
  const score = disciplineScore(acc);
  const weakest = [...pillars(acc)].sort((a, b) => a.value / a.max - b.value / b.max)[0];
  const over = acc.wallets.filter((w) => w.balance < 0);
  const unfunded = acc.wallets.filter((w) => w.balance < w.planned);
  const spent = acc.transactions.filter((t) => t.type === "expense").reduce((a, t) => a + t.amount, 0);

  if (/score|discipline|grade/.test(q))
    return `Your Financial Discipline Score is **${score}/100**. Your biggest lever right now is **${weakest.label}** (${weakest.value}/${weakest.max}): ${weakest.hint} Remember: the score measures habits, not how much money you have.`;

  if (/overspen|over budget|over plan|broke/.test(q) || (over.length && /help|fix/.test(q)))
    return over.length
      ? `${over.map((w) => `**${w.name}** is ${m(-w.balance)} over`).join(", ")}. No judgement. Pick one: log it as an exception, make a conscious trade-off from a wallet with room, or raise the plan if it was underestimated. Trade-offs earn the most discipline points.`
      : "Nothing is over plan right now. Quiet is good: silence is also a feature.";

  if (/fund|deposit|main wallet|allocate|job/.test(q))
    return acc.main > 0
      ? `You have **${m(acc.main)}** sitting unassigned in your Main Wallet. ${unfunded.length ? `${unfunded.length} wallet(s) still need ${m(unfunded.reduce((a, w) => a + (w.planned - Math.max(0, w.balance)), 0))} to hit plan. Use “Fund to plan” to give that cash a job in one tap.` : "All wallets are at plan. Consider a goal contribution."}`
      : `Your Main Wallet is empty. When money lands, deposit it and immediately split it across your wallets. Money without a job tends to wander.`;

  if (/save|goal|emergency|target/.test(q)) {
    const g = acc.goals[0];
    return g
      ? `**${g.name}** is at ${m(g.saved)} of ${m(g.target)} (${Math.round((g.saved / g.target) * 100)}%). Contributing on a ${g.frequency.toLowerCase()} rhythm beats big irregular deposits. Small, boring, consistent wins.`
      : "You don't have a goal yet. Start with an emergency fund of 3× your essential monthly spend: it's the goal that protects every other goal.";
  }

  if (/spend|where|categor/.test(q)) {
    const by = new Map<string, number>();
    acc.transactions.filter((t) => t.type === "expense").forEach((t) => by.set(t.category ?? "Other", (by.get(t.category ?? "Other") ?? 0) + t.amount));
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    return spent ? `You've recorded **${m(spent)}** in spending. The biggest category is **${top[0]}** at ${m(top[1])}. Is that the job you meant to give that money?` : "No spending logged yet. Record expenses against a wallet and I'll show you patterns.";
  }

  if (/move|realloc|transfer|trade/.test(q))
    return "Moving money between wallets is a **conscious trade-off**, not a failure. Open Wallets → Move, pick the wallet giving up money and the one receiving it. RAYFOLIO rewards intentional moves over silent overspending.";

  if (/^(hi|hello|hey)\b/.test(q))
    return `Hi ${firstName}! I'm RF, your financial companion for **${acc.name}**. Ask me about your wallets, spending, goals or score, or tell me what you earned or spent and I'll set it up for you to apply.`;

  return `Here's where you stand: score **${score}/100**, ${m(acc.main)} unassigned, ${acc.wallets.length} wallets, ${acc.goals.length} goal(s). Try asking: “How do I raise my score?”, “Where did my money go?” or “What should I fund next?”`;
}

/** The compact account summary the server-side AI coach gets (no raw transactions or bank alerts). */
export function coachSnapshot(acc: Account, all: Account[] = []) {
  const by = new Map<string, number>();
  acc.transactions.filter((t) => t.type === "expense").forEach((t) => by.set(t.category ?? "Other", (by.get(t.category ?? "Other") ?? 0) + t.amount));
  const cut = (s: string, n: number) => s.slice(0, n);
  return {
    accountName: cut(acc.name, 60),
    currency: acc.currency,
    occupation: cut(acc.occupation, 80),
    budget: acc.budget,
    mainWallet: acc.main,
    score: disciplineScore(acc),
    pillars: pillars(acc).map((p) => ({ label: cut(p.label, 40), value: p.value, max: p.max })),
    wallets: acc.wallets.slice(0, 40).map((w) => ({ name: cut(w.name, 40), planned: w.planned, balance: w.balance })),
    goals: acc.goals.slice(0, 20).map((g) => ({ name: cut(g.name, 40), target: g.target, saved: g.saved, frequency: g.frequency })),
    spendingByCategory: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([category, amount]) => ({ category: cut(category, 40), amount })),
    kind: acc.kind,
    otherProfiles: all.filter((a) => a.id !== acc.id).slice(0, 10).map((a) => ({ name: cut(a.name, 60), kind: a.kind })),
  };
}
