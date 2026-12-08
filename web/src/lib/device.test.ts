import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const g = globalThis as unknown as { window: object; localStorage: Mem; sessionStorage: Mem };
g.window = {};
beforeEach(() => {
  g.localStorage = new Mem();
  g.sessionStorage = new Mem();
});
const d = await import("./device.ts");
const DAY = 86_400_000;

test("kept signed in by default; unticked keeps the login and records only for this browser session", () => {
  d.writeDevice("k", "1");
  assert.equal(g.localStorage.getItem("k"), "1");
  d.setRememberMe(false);
  d.writeDevice("k", "2");
  assert.equal(g.localStorage.getItem("k"), null, "moved out of localStorage");
  assert.equal(g.sessionStorage.getItem("k"), "2");
  assert.equal(d.readDevice("k"), "2");
  d.removeDevice("k");
  assert.equal(d.readDevice("k"), null);
});

test("30 days without use signs the browser out and leaves a note; use keeps it signed in", () => {
  const t0 = Date.UTC(2026, 11, 1);
  d.markActive(t0);
  g.localStorage.setItem("auth", "token");
  assert.equal(d.expireIfIdle("auth", t0 + 29 * DAY), false);
  d.markActive(t0 + 29 * DAY);
  assert.equal(d.expireIfIdle("auth", t0 + 58 * DAY), false, "activity moved the clock");
  assert.equal(d.expireIfIdle("auth", t0 + 60 * DAY), true);
  assert.equal(g.localStorage.getItem("auth"), null);
  assert.equal(d.takeIdleNote(), true);
  assert.equal(d.takeIdleNote(), false, "note shown once");
});

test("activity is written at most once an hour", () => {
  d.markActive(1_700_000_000_000);
  d.markActive(1_700_000_060_000);
  assert.equal(g.localStorage.getItem("rayfolio:lastActive"), "1700000000000");
});
