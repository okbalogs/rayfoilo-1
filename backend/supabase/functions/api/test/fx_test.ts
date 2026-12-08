import { assertEquals } from "@std/assert";
import { resetFxCache } from "../routes/fx.ts";
import { setup } from "./helpers.ts";

const LIVE = { NGN: 1500, USD: 1, GBP: 0.8, EUR: 0.9, CAD: 1.4, KES: 130, GHS: 15, ZAR: 18 };

Deno.test("fx: live rates are served and stored for the database's limit check", async () => {
  resetFxCache();
  const t = setup({}, (c) => (c.url.includes("er-api.com") ? { json: { rates: LIVE } } : undefined));
  const r = await t.req("GET", "/v1/fx");
  assertEquals([r.json.source, r.json.rates.NGN], ["live", 1500]);
  assertEquals(t.fxSaved, [LIVE]);
  resetFxCache();
});

Deno.test("fx: fallback rates are not stored", async () => {
  resetFxCache();
  const t = setup();
  assertEquals((await t.req("GET", "/v1/fx")).json.source, "fallback");
  assertEquals(t.fxSaved, []);
  resetFxCache();
});
