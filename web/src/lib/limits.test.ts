import assert from "node:assert/strict";
import { test } from "node:test";
import { activeAllocation, headroom, roomIn } from "./limits.ts";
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
