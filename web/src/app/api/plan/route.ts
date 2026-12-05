import { CURRENCY_CODES } from "@/lib/currency";
import type { PlanRequest } from "@/lib/ai";
import { PlannerError, planWithGemini } from "@/lib/gemini";

/*
 * POST /api/plan: design a wallet plan with Gemini.
 * Called by the web app and by the Capacitor app (from a capacitor:// or
 * https://localhost origin), so it answers CORS preflights for those.
 */

const APP_ORIGINS = ["capacitor://localhost", "https://localhost", "http://localhost", "ionic://localhost"];

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  const extra = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!origin || ![...APP_ORIGINS, ...extra].includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cors(req) });
}

export async function POST(req: Request) {
  const headers = cors(req);
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

  let body: Partial<PlanRequest>;
  try {
    body = await req.json();
  } catch {
    return fail("Send JSON", 400);
  }
  const budget = Math.round(Number(body.budget));
  const occupation = typeof body.occupation === "string" ? body.occupation.trim().slice(0, 80) : "";
  const currency = CURRENCY_CODES.find((c) => c === body.currency) ?? "NGN";
  if (!Number.isFinite(budget) || budget <= 0 || budget > 1e12) return fail("Budget must be a positive number", 400);
  if (!occupation) return fail("Occupation is required", 400);
  const context = Array.isArray(body.context) ? body.context.filter((c): c is string => typeof c === "string").map((c) => c.slice(0, 60)).slice(0, 10) : [];
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";

  try {
    const plan = await planWithGemini({ budget, occupation, currency, context, notes }, AbortSignal.timeout(22_000));
    return Response.json(plan, { headers });
  } catch (e) {
    const status = e instanceof PlannerError ? e.status : 502;
    return fail(e instanceof Error && e.name !== "TimeoutError" ? e.message : "Gemini took too long", status);
  }
}
