import { assert, assertEquals, assertMatch } from "@std/assert";
import { setup } from "./helpers.ts";

Deno.test("membership: made once by the server, title follows the plan, history kept", async () => {
  const t = setup();
  const { token, id } = t.addUser("ada@example.com", "Ada");
  assertEquals((await t.req("GET", "/v1/membership")).status, 401);
  assertEquals((await t.req("GET", "/v1/membership", { token })).json.membership, null);

  const r = await t.req("POST", "/v1/membership", { token });
  assertEquals(r.status, 200, JSON.stringify(r.json));
  const card = r.json.membership;
  assertMatch(card.memberId, /^RF-\d{4}-[A-HJ-NP-Z2-9]{6}$/);
  assertEquals([card.name, card.tier, card.title, card.publicVerify], ["Ada Ade", "Junior", "The Rising Star", true]);

  // Claiming again keeps the same ID.
  assertEquals((await t.req("POST", "/v1/membership", { token })).json.membership.memberId, card.memberId);

  // Upgrading changes the title and adds to the history; the ID stays.
  t.subs.set(id, { userId: id, tier: "Manager", status: "active", planCode: null, customerCode: null, subscriptionCode: null, emailToken: null, currentPeriodEnd: new Date(Date.now() + 86400_000) });
  const up = (await t.req("GET", "/v1/membership", { token })).json.membership;
  assertEquals([up.memberId, up.tier, up.title], [card.memberId, "Manager", "The Strategist"]);
  assertEquals(up.history.map((h: { tier: string }) => h.tier), ["Manager", "Junior"]);
  // Reading again doesn't add more history.
  assertEquals((await t.req("GET", "/v1/membership", { token })).json.membership.history.length, 2);
});

Deno.test("membership: public verification shows no private details and can be switched off", async () => {
  const t = setup();
  const { token } = t.addUser("bola@example.com", "Bola");
  const { memberId } = (await t.req("POST", "/v1/membership", { token })).json.membership;

  const v = await t.req("GET", `/v1/verify/${memberId.toLowerCase()}`);
  assertEquals(v.status, 200, JSON.stringify(v.json));
  assertEquals(v.json, { memberId, name: "Bola A.", tier: "Junior", title: "The Rising Star", memberSince: new Date().toISOString().slice(0, 10), valid: true });
  assert(!JSON.stringify(v.json).includes("bola@example.com"), "no email");

  assertEquals((await t.req("GET", "/v1/verify/RF-2026-ZZZZZZ")).status, 404);
  assertEquals((await t.req("GET", "/v1/verify/not-an-id")).status, 404);

  const off = await t.req("PATCH", "/v1/membership", { token, body: { publicVerify: false } });
  assertEquals(off.json.membership.publicVerify, false);
  assertEquals((await t.req("GET", `/v1/verify/${memberId}`)).status, 404);

  const other = t.addUser("chidi@example.com");
  assertEquals((await t.req("PATCH", "/v1/membership", { token: other.token, body: { publicVerify: true } })).status, 404);
});

Deno.test("membership: verification is rate-limited per IP", async () => {
  const t = setup();
  for (let i = 0; i < 30; i++) await t.req("GET", "/v1/verify/RF-2026-ZZZZZZ", { headers: { "x-forwarded-for": "1.2.3.4" } });
  assertEquals((await t.req("GET", "/v1/verify/RF-2026-ZZZZZZ", { headers: { "x-forwarded-for": "1.2.3.4" } })).status, 429);
});
