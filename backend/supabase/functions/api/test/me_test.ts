import { assertEquals } from "@std/assert";
import { setup } from "./helpers.ts";

Deno.test("me: needs a valid Supabase token", async () => {
  const t = setup();
  assertEquals((await t.req("GET", "/v1/me")).status, 401);
  assertEquals((await t.req("GET", "/v1/me", { token: "nope" })).json.error.code, "session_expired");
});

Deno.test("me: profile and plan, then update", async () => {
  const t = setup();
  const { token, id } = t.addUser("tola@example.com");
  const r = await t.req("GET", "/v1/me", { token });
  assertEquals(r.json.user, { id, email: "tola@example.com", firstName: "Tola", lastName: "Ade" });
  assertEquals(r.json.plan.tier, "Junior");
  const p = await t.req("PATCH", "/v1/me", { token, body: { firstName: "Bola", phone: "0803 123 4567" } });
  assertEquals(p.json.user.firstName, "Bola");
  assertEquals(p.json.user.phone, "08031234567");
  assertEquals((await t.req("PATCH", "/v1/me", { token, body: { phone: "123" } })).status, 400);
});

Deno.test("me: delete account checks the password and cancels a paid plan", async () => {
  const disabled: string[] = [];
  const t = setup({}, (c) => (c.url.endsWith("/subscription/disable") ? (disabled.push((c.body as { code: string }).code), { json: { status: true, data: null } }) : undefined));
  const { token, id } = t.addUser("del@example.com");
  await t.store.upsertSubscription({ userId: id, tier: "Senior", status: "active", planCode: "PLN_1", customerCode: "CUS_1", subscriptionCode: "SUB_9", emailToken: "tok", currentPeriodEnd: new Date(Date.now() + 864e5) });
  assertEquals((await t.req("DELETE", "/v1/me", { token, body: { password: "wrong" } })).json.error.code, "wrong_password");
  assertEquals((await t.req("DELETE", "/v1/me", { token, body: { password: "secret123" } })).status, 204);
  assertEquals(disabled, ["SUB_9"]);
  assertEquals(t.deleted, [id]);
});

Deno.test("CORS: the site and the Android app, nobody else", async () => {
  const t = setup();
  const pre = (origin: string) => t.req("OPTIONS", "/v1/me", { headers: { origin, "access-control-request-method": "GET" } });
  assertEquals((await pre("https://rayfolio.test")).headers.get("access-control-allow-origin"), "https://rayfolio.test");
  assertEquals((await pre("https://localhost")).headers.get("access-control-allow-origin"), "https://localhost");
  assertEquals((await pre("https://evil.example")).headers.get("access-control-allow-origin"), null);
});

Deno.test("me: a Google-only user (no password) deletes the account by typing DELETE", async () => {
  const t = setup();
  const { id, token } = t.addUser("g@example.com", "Gina", null);
  assertEquals((await t.req("DELETE", "/v1/me", { token, body: {} })).json.error.code, "confirm_required");
  assertEquals((await t.req("DELETE", "/v1/me", { token, body: { password: "anything" } })).json.error.code, "confirm_required");
  assertEquals((await t.req("DELETE", "/v1/me", { token, body: { confirm: "delete" } })).status, 204);
  assertEquals(t.deleted, [id]);
});
