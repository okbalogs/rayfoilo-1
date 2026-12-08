import assert from "node:assert/strict";
import { test } from "node:test";
import { activeDays, badges, challengeProgress, currentStreak, journeyProgress, longestStreak, monthAwards, monthStats } from "./achievements.ts";
import type { Account, Transaction, TxType } from "./types.ts";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
let n = 0;
const tx = (type: TxType, amount: number, when: number | undefined, extra: Partial<Transaction> = {}): Transaction => ({ id: `t${++n}`, seq: n, type, amount, label: type, status: "Completed", walletId: "w1", at: when, ...extra });
const acc = (transactions: Transaction[], extra: Partial<Account> = {}): Account => ({
  id: "a", name: "P", kind: "Personal", currency: "NGN", occupation: "", budget: 0, main: 0, goals: [], seq: 0, transactions,
  wallets: [{ id: "w1", name: "Food", icon: "", color: "", planned: 10_000, balance: 5_000, subwallets: [] }],
  stats: { reallocations: 0, exceptions: 0, overspends: 0, planAdjusts: 0 }, ...extra,
});

test("streaks count deliberate actions on consecutive days; undated records and transfers don't count", () => {
  const a = acc([tx("expense", 100, at(2026, 12, 5)), tx("fund", 100, at(2026, 12, 6)), tx("goal", 100, at(2026, 12, 7)), tx("transfer", 100, at(2026, 12, 3)), tx("expense", 100, undefined), tx("expense", 50, at(2026, 12, 1), { walletId: undefined })]);
  const days = activeDays(a);
  assert.equal(days.size, 3);
  assert.equal(currentStreak(days, at(2026, 12, 7)), 3);
  assert.equal(currentStreak(days, at(2026, 12, 8)), 3, "yesterday still counts");
  assert.equal(currentStreak(days, at(2026, 12, 9)), 0);
  assert.equal(longestStreak(days), 3);
});

test("month stats and awards come from that month's records only", () => {
  const nov = [tx("expense", 500, at(2026, 11, 3), { status: "Overspend" })];
  const dec: Transaction[] = [tx("inflow", 100_000, at(2026, 12, 1)), tx("fund", 50_000, at(2026, 12, 1)), tx("goal", 15_000, at(2026, 12, 2))];
  for (let d = 1; d <= 20; d++) dec.push(tx("expense", 1_000, at(2026, 12, d)));
  const a = acc([...nov, ...dec]);
  const s = monthStats(a, "2026-12");
  assert.equal(s.income, 100_000);
  assert.equal(s.spending, 20_000);
  assert.equal(s.activeDays, 20);
  assert.equal(s.topWallet?.name, "Food");
  const won = monthAwards(a, "2026-12").filter((x) => x.earned).map((x) => x.key);
  assert.deepEqual(won.sort(), ["comeback", "consistent", "improved", "planner", "savings"]);
  assert.deepEqual(monthAwards(a, "2026-11").filter((x) => x.earned), []);
});

test("badges need behaviour, not money: a big deposit alone earns no savings badge", () => {
  const rich = acc([tx("inflow", 50_000_000, at(2026, 12, 1))]);
  const earned = (a: Account) => badges(a, at(2026, 12, 7)).filter((b) => b.earned).map((b) => b.key);
  assert.ok(!earned(rich).includes("save10"));
  const saver = acc([tx("inflow", 20_000, at(2026, 12, 1)), tx("goal", 2_000, at(2026, 12, 1))]);
  assert.ok(earned(saver).includes("save10") && earned(saver).includes("first-save"));
});

test("journey marks days done, missed, today and upcoming", () => {
  const a = acc([tx("expense", 100, at(2026, 12, 1)), tx("fund", 100, at(2026, 12, 3))], { journey: { startedAt: at(2026, 12, 1) } });
  const j = journeyProgress(a, at(2026, 12, 4))!;
  assert.deepEqual(j.days.slice(0, 5).map((d) => d.state), ["done", "missed", "done", "today", "upcoming"]);
  assert.equal(j.done, 2);
  assert.equal(j.finished, false);
  assert.equal(journeyProgress(acc([]), at(2026, 12, 4)), null);
});

test("Mastermind challenge counts only records inside its window", () => {
  const a = acc([tx("inflow", 10_000, at(2026, 11, 30)), tx("inflow", 10_000, at(2026, 12, 2)), tx("goal", 2_000, at(2026, 12, 3))], { challenge: { kind: "mastermind", startedAt: at(2026, 12, 1) } });
  const c = challengeProgress(a, at(2026, 12, 10))!;
  assert.equal(c.elapsed, 10);
  assert.equal(c.goals.find((g) => g.label === "Savings rate")!.value, 20);
  assert.equal(c.met, false);
});
