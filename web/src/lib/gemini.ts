import "server-only";
import { ICON_KEYS, WALLET_PALETTE, type Blueprint } from "./allocation";
import type { PlanRequest } from "./ai";

/*
 * Gemini wallet planner. Runs on the server only: the API key never reaches the
 * browser or the mobile app. Uses the REST generateContent endpoint with a
 * response schema, so the answer is always JSON in the shape below.
 *
 * Env:
 *   GEMINI_API_KEY  required to use Gemini (otherwise the client falls back to the offline planner)
 *   GEMINI_MODEL    optional, defaults to Google's "latest Flash" alias
 *   GEMINI_API_BASE optional, e.g. an API gateway or a local mock for tests
 */

const ENDPOINT = `${(process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com").replace(/\/$/, "")}/v1beta/models`;
export const DEFAULT_MODEL = "gemini-flash-latest";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING", description: "One or two plain sentences explaining the plan to the user." },
    wallets: {
      type: "ARRAY",
      minItems: 3,
      maxItems: 7,
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING", description: "Short wallet name, max 28 characters." },
          icon: { type: "STRING", enum: [...ICON_KEYS] },
          percent: { type: "INTEGER", description: "Share of the monthly budget, 1-80." },
          reason: { type: "STRING", description: "One short sentence on why this wallet matters for this person." },
          subwallets: {
            type: "ARRAY",
            maxItems: 4,
            items: {
              type: "OBJECT",
              properties: { name: { type: "STRING" }, percent: { type: "INTEGER", description: "Share of the parent wallet." } },
              required: ["name", "percent"],
            },
          },
        },
        required: ["name", "icon", "percent", "reason", "subwallets"],
      },
    },
  },
  required: ["summary", "wallets"],
};

const SYSTEM = `You are RAYFOLIO's money planner for earners in Nigeria and across Africa.
RAYFOLIO's method: give every unit of income a job before it is spent. Plans are date-free: no bills calendar, just wallets with planned amounts.
Design 3 to 7 primary wallets for the user's monthly budget, shaped by their occupation and anything they tell you.
Rules:
- Percentages across wallets must add up to exactly 100.
- Always include some savings or a buffer (at least 10% combined) unless the budget is extremely small; then explain the trade-off in the summary.
- Respect what the user tells you: rent, dependants, debts, irregular income, goals.
- Use local reality: transport, data, family support, generator fuel, school fees where relevant.
- Names are short and human ("Rent & bills", not "Housing Expenditure Allocation").
- Never give investment, tax or legal advice beyond setting money aside. No product recommendations.
- Write the summary and reasons in plain, warm, non-judgemental English.`;

type GeminiWallet = { name: string; icon: string; percent: number; reason: string; subwallets: { name: string; percent: number }[] };

export class PlannerError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

export async function planWithGemini(input: PlanRequest, signal?: AbortSignal): Promise<{ summary: string; blueprints: Blueprint[]; model: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new PlannerError("Gemini is not configured on this server", 503);
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  const prompt = [
    `Monthly budget: ${input.budget.toLocaleString("en-NG")} ${input.currency}`,
    `Occupation: ${input.occupation}`,
    input.context?.length ? `About them: ${input.context.join("; ")}` : null,
    input.notes ? `In their own words: ${input.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.4 },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Gemini error", res.status, detail.slice(0, 500));
    throw new PlannerError(`Gemini returned ${res.status}`);
  }
  const data = await res.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
  if (!text) throw new PlannerError("Gemini returned no plan");

  let parsed: { summary?: string; wallets?: GeminiWallet[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PlannerError("Gemini returned malformed JSON");
  }
  return { summary: clean(parsed.summary, 400), blueprints: normalise(parsed.wallets ?? []), model };
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Defensive clean-up: never trust the model's numbers or names blindly. */
export function normalise(wallets: GeminiWallet[]): Blueprint[] {
  const seen = new Set<string>();
  const out: Blueprint[] = [];
  for (const w of wallets.slice(0, 7)) {
    let name = clean(w?.name, 28);
    if (!name) continue;
    while (seen.has(name.toLowerCase())) name = `${name} 2`;
    seen.add(name.toLowerCase());
    const pct = Math.max(1, Math.min(80, Math.round(Number(w.percent) || 0)));
    const subs = (Array.isArray(w.subwallets) ? w.subwallets : [])
      .slice(0, 4)
      .map((s) => [clean(s?.name, 24), Math.max(1, Math.round(Number(s?.percent) || 0))] as [string, number])
      .filter(([n]) => n);
    out.push({
      name,
      icon: (ICON_KEYS as readonly string[]).includes(w.icon) ? w.icon : "wallet",
      color: WALLET_PALETTE[out.length % WALLET_PALETTE.length],
      pct,
      subs,
      reason: clean(w.reason, 160) || undefined,
    });
  }
  if (out.length < 2) throw new PlannerError("Gemini's plan had too few wallets");
  return out;
}
