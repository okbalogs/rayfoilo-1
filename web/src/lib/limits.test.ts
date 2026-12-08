import assert from "node:assert/strict";
import { test } from "node:test";
import { activeAllocation, headroom, roomIn, undoExcessFunding } from "./limits.ts";
import type { Transaction } from "./types.ts";
import type { Account, Wallet } from "./types.ts";

const w = (balance: number): Wallet => ({ id: String(Math.random()), name: "W", icon: "wallet", color: "#000", planned: 0, balance, subwallets: [] });
const acc = (wallets: Wallet[], extra: Partial<Account> = {}): Account => ({
  id: String(Math.random()), name: "P", kind: "Personal", currency: "NGN", occupation: "", budget: 0, main: 0, wallets, goals: [], transactions: [], seq: 0,
  stats: { reallocations: 0, exceptions: 0, overspends: 0, planAdjusts: 0 }, ...extra,
});

test("counts active wallet balances across profiles, not the Main Wallet or archived wallets", () => {
  const a = acc([w(200_000), w(-5_000)], { main: 1_000_000, archived: [w(900_000)] });
  const b = acc([w(100_000)], { kind: "Business" });
  assert.equal(activeAllocation([a, b]), 300_000);
  assert.equal(headroom([a, b], "Junior"), 200_000);
});

test("other currencies are converted to NGN, and room is given back in the profile's currency", () => {
  const usd = acc([w(100)], { currency: "USD" });
  const ngn = acc([w(0)]);
  assert.ok(activeAllocation([usd, ngn]) > 100, "USD converted up to NGN");
  const room = roomIn(usd, [usd, ngn], "Junior");
  assert.ok(room > 0 && room < 500_000, "room in USD is small");
});

test("Partner is unlimited; going over after a downgrade leaves no room but keeps the data", () => {
  const a = acc([w(2_000_000)]);
  assert.equal(roomIn(a, [a], "Partner"), Number.POSITIVE_INFINITY);
  assert.equal(headroom([a], "Junior"), 0);
  assert.equal(a.wallets[0].balance, 2_000_000);
});

const t = (id: string, type: Transaction["type"], amount: number, walletId: string, at: number): Transaction => ({ id, seq: at, type, amount, label: type, walletId, status: "Completed", at });

test("over the limit after offline changes: only unsaved funding is undone, newest first; the rest stays", () => {
  const food: Wallet = { ...w(450_000), id: "food" };
  const rent: Wallet = { ...w(150_000), id: "rent", subwallets: [{ id: "s", name: "Sub", planned: 0, balance: 150_000 }] };
  const a = acc([food, rent], {
    main: 0,
    seq: 10,
    transactions: [t("old", "fund", 400_000, "food", 1), t("spend", "expense", 20_000, "food", 5), t("f1", "fund", 70_000, "food", 6), t("f2", "fund", 150_000, "rent", 7), t("inc", "inflow", 300_000, "", 8)],
  });
  // Saved on the server: "old" only. Total 600k on Junior (500k): undo 100k, newest funding first.
  const r = undoExcessFunding([a], new Set(["old"]), "Junior", 99);
  assert.equal(r.under, true);
  assert.equal(r.undone, 100_000);
  assert.equal(rent.balance, 50_000, "newest funding (rent) undone first, only as much as needed");
  assert.equal(rent.subwallets[0]!.balance, 50_000, "sub-wallet follows");
  assert.equal(food.balance, 450_000, "older funding untouched");
  assert.equal(a.main, 100_000, "money back in the Main Wallet");
  assert.equal(activeAllocation([a]), 500_000);
  assert.ok(a.transactions.some((x) => x.id === "spend") && a.transactions.some((x) => x.id === "inc"), "offline spending and income kept");
  assert.equal(a.transactions[0]!.system, true, "the undo is recorded, marked as RAYFOLIO's");
});

test("saved funding is never undone; when unsaved funding isn't enough it says so", () => {
  const a = acc([{ ...w(700_000), id: "x" }], { transactions: [t("saved", "fund", 700_000, "x", 1)] });
  const r = undoExcessFunding([a], new Set(["saved"]), "Junior");
  assert.deepEqual(r, { undone: 0, under: false });
  assert.equal(a.wallets[0]!.balance, 700_000);
  assert.deepEqual(undoExcessFunding([a], new Set(), "Partner"), { undone: 0, under: true });
});
