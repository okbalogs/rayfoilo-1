import { assert, assertEquals } from "@std/assert";
import { setup } from "./helpers.ts";

Deno.test("security headers on every response", async () => {
  const t = setup();
  const r = await t.req("GET", "/health");
  assertEquals(r.headers.get("x-content-type-options"), "nosniff");
  assertEquals(r.headers.get("x-frame-options"), "SAMEORIGIN");
  assertEquals(r.headers.get("cache-control"), "no-store");
  assert(r.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
  assert(r.headers.get("strict-transport-security"));
});

Deno.test("deleting an account allows 5 password tries per 15 minutes", async () => {
  const t = setup();
  const { id, token } = t.addUser("brute@example.com");
  for (let i = 0; i < 5; i++) assertEquals((await t.req("DELETE", "/v1/me", { token, body: { password: `guess${i}` } })).json.error.code, "wrong_password");
  const blocked = await t.req("DELETE", "/v1/me", { token, body: { password: "secret123" } });
  assertEquals(blocked.status, 429);
  assertEquals(blocked.json.error.code, "rate_limited");
  assertEquals(blocked.headers.get("retry-after"), "900");
  assertEquals(t.deleted, []);
  t.resetLimits();
  assertEquals((await t.req("DELETE", "/v1/me", { token, body: { password: "secret123" } })).status, 204);
  assertEquals(t.deleted, [id]);
});

Deno.test("public endpoints are limited per IP, not shared between callers", async () => {
  const t = setup({}, (c) => (c.url.includes("er-api") ? { json: { result: "success", rates: { NGN: 1500, USD: 1 } } } : undefined));
  const ip = (a: string) => ({ headers: { "x-forwarded-for": `${a}, 10.0.0.1` } });
  for (let i = 0; i < 60; i++) assertEquals((await t.req("GET", "/v1/fx", ip("203.0.113.5"))).status, 200);
  assertEquals((await t.req("GET", "/v1/fx", ip("203.0.113.5"))).status, 429);
  assertEquals((await t.req("GET", "/v1/fx", ip("198.51.100.7"))).status, 200);
});
