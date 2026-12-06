// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { passwordProblem } from "./password.ts";

test("accepts 8+ characters with lower, upper and a digit", () => {
  assert.equal(passwordProblem("Rayfolio1"), null);
  assert.equal(passwordProblem("aB3$%^&*()"), null);
});

test("names what is missing", () => {
  assert.equal(passwordProblem("short1A"), "Your password needs 8 characters.");
  assert.equal(passwordProblem("alllowercase"), "Your password needs an uppercase letter and a number.");
  assert.equal(passwordProblem(""), "Your password needs 8 characters, a lowercase letter, an uppercase letter and a number.");
});
