// Run with: npm test   (Node's built-in test runner with type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAlert, type RawAlert } from "./detect.ts";

const p = (text: string, extra: Partial<RawAlert> = {}) => parseAlert({ id: "1", pkg: "com.google.android.apps.messaging", text, ...extra });

test("bank SMS debit with labelled amount and balance", () => {
  const d = p("Acct: 012****345 Amt: NGN5,000.00 DR Desc: POS PURCHASE SHOPRITE LEKKI Avail Bal: NGN45,000.00 Date: 04-12-2026");
  assert.equal(d?.direction, "debit");
  assert.equal(d?.amount, 5000);
  assert.equal(d?.balance, 45000);
  assert.equal(d?.counterparty, "Pos Purchase Shoprite Lekki");
  assert.equal(d?.source, "SMS");
});

test("bank SMS credit with CR marker and no currency on the amount", () => {
  const d = p("Acct:22XXXX12 CR Amt:250,000.00 Desc:SALARY DEC Bal:300,500.00");
  assert.equal(d?.direction, "credit");
  assert.equal(d?.amount, 250000);
  assert.equal(d?.balance, 300500);
});

test("fintech push: money sent", () => {
  const d = p("Transfer Successful. You have sent ₦2,500.00 to JOHN DOE.", { pkg: "team.opay.pay", title: "OPay" });
  assert.equal(d?.direction, "debit");
  assert.equal(d?.amount, 2500);
  assert.equal(d?.counterparty, "John Doe");
  assert.equal(d?.source, "OPay");
});

test("fintech push: money received", () => {
  const d = p("You just received ₦20,000 from Ada Obi", { pkg: "com.kudabank.app" });
  assert.equal(d?.direction, "credit");
  assert.equal(d?.amount, 20000);
  assert.equal(d?.counterparty, "Ada Obi");
});

test("Debit Alert headline", () => {
  const d = p("Amt:NGN1,000.00 Acc:123**890 Desc:AIRTIME MTN Bal:NGN9,000.00", { title: "Debit Alert" });
  assert.equal(d?.direction, "debit");
  assert.equal(d?.amount, 1000);
});

test("ignores OTPs, failures and offers", () => {
  assert.equal(p("Your OTP for a transfer of NGN5,000.00 is 123456"), null);
  assert.equal(p("Transfer of ₦3,000 failed. Insufficient funds."), null);
  assert.equal(p("You can borrow up to ₦500,000 today!"), null);
  assert.equal(p("Ada requested ₦4,000 from you"), null);
});

test("ignores messages without an amount or direction", () => {
  assert.equal(p("Your account statement is ready"), null);
  assert.equal(p("Price list: ₦4,000 per bag"), null);
});
