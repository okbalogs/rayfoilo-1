import { assert, assertEquals, assertMatch } from "@std/assert";
import { normalise } from "../services/planner.ts";
import { setup, type Handler } from "./helpers.ts";

const plan = {
  summary: "Rent first, then food and transport, with a buffer.",
  wallets: [
    { name: "Rent & bills", icon: "home", percent: 40, reason: "Rent is due monthly.", subwallets: [{ name: "Rent", percent: 80 }, { name: "Power", percent: 20 }] },
    { name: "Food", icon: "food", percent: 25, reason: "Eat well.", subwallets: [] },
    { name: "Transport", icon: "not-an-icon", percent: 15, reason: "Getting to work.", subwallets: [] },
    { name: "Savings", icon: "piggy", percent: 20, reason: "A buffer.", subwallets: [] },
  ],
};

const xai = (content: (body: { messages: { role: string; content: string }[] }) => string): Handler => (c) =>
  c.url === "https://api.x.ai/v1/chat/completions" ? { json: { choices: [{ message: { role: "assistant", content: content(c.body as never) } }] } } : undefined;

const snapshot = {
  accountName: "Personal", currency: "NGN", occupation: "Student", budget: 150000, mainWallet: 20000, score: 42,
  pillars: [{ label: "Funding", value: 10, max: 20 }],
  wallets: [{ name: "Food", planned: 40000, balance: -2000 }],
  goals: [{ name: "Laptop", target: 400000, saved: 50000, frequency: "Monthly" }],
  spendingByCategory: [{ category: "Food", amount: 42000 }],
};

const coachAnswer = {
  reply: "Your **Food** wallet is ₦2,000 over. Tap Apply to move ₦2,000 from Savings.",
  actions: [
    { type: "move", name: "", from: "Savings", to: "Food", amount: 2000, icon: "wallet", frequency: "Monthly" },
    { type: "create_wallet", name: "  Laptop   fund ", from: "", to: "", amount: 15000.4, icon: "laptop", frequency: "Monthly" },
    { type: "move", name: "", from: "Food", to: "food", amount: 10, icon: "wallet", frequency: "Monthly" },
    { type: "create_goal", name: "Rent", from: "", to: "", amount: -5, icon: "wallet", frequency: "Yearly" },
    { type: "record_income", name: "Salary", from: "", to: "", amount: 150000, icon: "wallet", frequency: "Monthly" },
    { type: "record_expense", name: "Lunch", from: "Food", to: "", amount: 3500, icon: "wallet", frequency: "Monthly" },
    { type: "record_expense", name: "Lunch", from: "", to: "", amount: 3500, icon: "wallet", frequency: "Monthly" },
    { type: "transfer_profile", name: "My pay", from: "", to: "Personal", amount: 50000, icon: "wallet", frequency: "Monthly" },
  ],
};

Deno.test("Grok AI", async (s) => {
  const t = setup({}, xai((b) => (b.messages.some((m) => m.content.includes("monthly budget") || m.content.startsWith("Monthly budget")) ? JSON.stringify(plan) : JSON.stringify(coachAnswer))));

  await s.step("plan: calls Grok with a strict JSON schema and cleans the answer", async () => {
    const { token } = t.addUser("tola@example.com");
    const r = await t.req("POST", "/v1/ai/plan", { token, body: { budget: 150000, currency: "NGN", occupation: "Student", context: ["Pays rent"], notes: "I send money home" } });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    assertEquals(r.json.blueprints.length, 4);
    assertEquals(r.json.blueprints[2].icon, "wallet");
    assertEquals(r.json.blueprints[0].subs, [["Rent", 80], ["Power", 20]]);
    const call = t.calls.at(-1)!;
    assertEquals(call.headers.authorization, "Bearer xai-test");
    const b = call.body as { model: string; response_format: { type: string; json_schema: { strict: boolean } }; messages: { content: string }[] };
    assertEquals(b.model, "grok-4-1-fast-non-reasoning");
    assertEquals(b.response_format.type, "json_schema");
    assertEquals(b.response_format.json_schema.strict, true);
    assertMatch(b.messages[1].content, /I send money home/);
  });

  await s.step("plan: a new account is planned with its type, name and the user's other accounts", async () => {
    const { token } = t.addUser("ada@example.com");
    const body = {
      budget: 500000, currency: "NGN", occupation: "Trader", context: ["Supports family"], notes: "I sell fabrics",
      activities: ["Employed", "Business Owner"], businessType: "Clothing business",
      account: { name: "Ada's Fabrics", kind: "Business" },
      otherAccounts: [{ name: "Personal", kind: "Personal", occupation: "Trader", currency: "NGN", budget: 200000, wallets: ["Rent & bills", "Food", "Savings"] }],
    };
    const r = await t.req("POST", "/v1/ai/plan", { token, body });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    const msgs = (t.calls.at(-1)!.body as { messages: { content: string }[] }).messages;
    assertMatch(msgs[0].content, /Business profile/);
    assertMatch(msgs[1].content, /Profile to plan: "Ada's Fabrics" \(Business\)/);
    assertMatch(msgs[1].content, /What they do: Employed, Business Owner/);
    assertMatch(msgs[1].content, /Their business, in their words: """Clothing business"""/);
    assertMatch(msgs[1].content, /"Personal" \(Personal, Trader, 200,000 NGN\/month\): wallets "Rent & bills", "Food", "Savings"/);
    assertMatch(msgs[1].content, /Supports family/);
    const bad = await t.req("POST", "/v1/ai/plan", { token, body: { ...body, account: { name: "x", kind: "Joint" } } });
    assertEquals(bad.status, 400);
  });

  await s.step("a Groq key (gsk_) is sent to Groq with a Groq model", async () => {
    const g = setup({ XAI_API_KEY: "gsk_test" }, (c) => (c.url === "https://api.groq.com/openai/v1/chat/completions" ? { json: { choices: [{ message: { role: "assistant", content: JSON.stringify(plan) } }] } } : undefined));
    const { token } = g.addUser("gina@example.com");
    const r = await g.req("POST", "/v1/ai/plan", { token, body: { budget: 100000, currency: "NGN", occupation: "Nurse" } });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    assertEquals(r.json.model, "openai/gpt-oss-120b");
    const b = g.calls.at(-1)!.body as { model: string; reasoning_effort: string; max_tokens: number };
    assertEquals(g.calls.at(-1)!.headers.authorization, "Bearer gsk_test");
    assertEquals(b.reasoning_effort, "low");
    assertEquals(b.max_tokens, 3000);
  });

  await s.step("a schema validation failure is retried once in JSON mode", async () => {
    let n = 0;
    const r2 = setup({ XAI_API_KEY: "gsk_test" }, (c) => {
      if (!c.url.includes("groq.com")) return undefined;
      n += 1;
      return n === 1
        ? { status: 400, json: { error: { message: "Generated JSON does not match the expected schema.", code: "json_validate_failed" } } }
        : { json: { choices: [{ message: { role: "assistant", content: JSON.stringify(coachAnswer) } }] } };
    });
    const { token } = r2.addUser("retry@example.com");
    const r = await r2.req("POST", "/v1/ai/coach", { token, body: { message: "Move 2k to food", snapshot } });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    assertEquals(r.json.actions.length, 5);
    const [first, second] = r2.calls.filter((c) => c.url.includes("groq.com")).map((c) => c.body as { response_format: { type: string }; messages: { content: string }[] });
    assertEquals(first.response_format.type, "json_schema");
    assertEquals(second.response_format.type, "json_object");
    assertMatch(second.messages.at(-1)!.content, /matches this JSON schema/);
  });

  await s.step("a rate-limited Groq model falls back to the smaller one", async () => {
    const r3 = setup({ XAI_API_KEY: "gsk_test" }, (c) => {
      if (!c.url.includes("groq.com")) return undefined;
      return (c.body as { model: string }).model === "openai/gpt-oss-120b"
        ? { status: 429, json: { error: { message: "Rate limit reached", code: "rate_limit_exceeded" } } }
        : { json: { choices: [{ message: { role: "assistant", content: JSON.stringify(coachAnswer) } }] } };
    });
    const { token } = r3.addUser("busy@example.com");
    const r = await r3.req("POST", "/v1/ai/coach", { token, body: { message: "hi", snapshot } });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    assertEquals(r3.calls.filter((c) => c.url.includes("groq.com")).map((c) => (c.body as { model: string }).model), ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
  });

  await s.step("plan needs sign-in and valid input", async () => {
    assertEquals((await t.req("POST", "/v1/ai/plan", { body: { budget: 1, currency: "NGN", occupation: "x" } })).status, 401);
    const { token } = t.addUser("bad@example.com");
    assertEquals((await t.req("POST", "/v1/ai/plan", { token, body: { budget: -5, currency: "NGN", occupation: "x" } })).status, 400);
  });

  await s.step("coach: answers with the account snapshot and enforces the Junior daily limit", async () => {
    const { token } = t.addUser("coach@example.com");
    const r = await t.req("POST", "/v1/ai/coach", { token, body: { message: "I overspent, help", history: [{ who: "ai", text: "Hi!" }], snapshot } });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    assertMatch(r.json.reply, /Food/);
    assertEquals(r.json.remaining, 19);
    // Actions are cleaned: at most 5, no self-moves, no negative amounts, spending needs a wallet, names tidied.
    assertEquals(r.json.actions, [
      { type: "move", from: "Savings", to: "Food", amount: 2000 },
      { type: "create_wallet", name: "Laptop fund", amount: 15000, icon: "laptop" },
      { type: "record_income", name: "Salary", amount: 150000 },
      { type: "record_expense", from: "Food", name: "Lunch", amount: 3500 },
      { type: "transfer_profile", to: "Personal", name: "My pay", amount: 50000 },
    ]);
    assertEquals((t.calls.at(-1)!.body as { response_format: { json_schema: { name: string } } }).response_format.json_schema.name, "coach_reply");
    const sent = t.calls.at(-1)!.body as { messages: { role: string; content: string }[] };
    assertMatch(sent.messages[1].content, /"budget":150000/);
    // The plan comes from the server, not from the app.
    assertMatch(sent.messages[1].content, /Active plan \(verified by the server\): Junior, allocation limit 500,000 NGN/);
    assertMatch(sent.messages[0].content, /never ask for bank PINs/i);
    assertEquals(sent.messages.at(-1)!.content, "I overspent, help");
    for (let i = 0; i < 19; i++) {
      t.resetLimits(); // the per-minute burst limit is tested separately
      await t.req("POST", "/v1/ai/coach", { token, body: { message: "hi", snapshot } });
    }
    t.resetLimits();
    const limited = await t.req("POST", "/v1/ai/coach", { token, body: { message: "hi", snapshot } });
    assertEquals(limited.status, 429);
    assertEquals(limited.json.error.code, "ai_limit");
  });

  await s.step("reports Grok being unavailable so the app can fall back", async () => {
    const down = setup({}, (c) => (c.url.includes("x.ai") ? { status: 500, json: { error: "boom" } } : undefined));
    const { token } = down.addUser("d@example.com");
    const r = await down.req("POST", "/v1/ai/plan", { token, body: { budget: 1000, currency: "NGN", occupation: "Driver" } });
    assertEquals(r.status, 502);
    assertEquals(r.json.error.code, "ai_unavailable");
    const off = setup({ XAI_API_KEY: "" });
    const o = off.addUser("o@example.com");
    assertEquals((await off.req("POST", "/v1/ai/plan", { token: o.token, body: { budget: 1000, currency: "NGN", occupation: "Driver" } })).status, 503);
  });

  await s.step("normalise de-duplicates names and clamps numbers", () => {
    const out = normalise([
      { name: "Food", icon: "food", percent: 300, subwallets: [] },
      { name: "food", icon: "food", percent: -4, subwallets: [] },
    ]);
    assertEquals(out[0].pct, 80);
    assertEquals(out[1].pct, 1);
    assertEquals(out[1].name, "food 2");
  });
});
