import { generatePlan, planFromBlueprints, type Blueprint } from "./allocation";
import type { Currency } from "./currency";
import type { Wallet } from "./types";

/*
 * Client side of the AI planner. Calls the RAYFOLIO server (/api/plan), which
 * talks to Gemini. In the Capacitor app the pages are static files, so the
 * server lives at NEXT_PUBLIC_API_BASE (the deployed web app). If the server
 * or Gemini is unavailable, the offline archetype engine takes over so
 * onboarding never dead-ends.
 */

export type PlanRequest = {
  budget: number;
  currency: Currency;
  occupation: string;
  /** Quick facts picked from chips, e.g. "Pays rent", "Supports family". */
  context?: string[];
  /** Free text from the user. */
  notes?: string;
};

export type PlanResponse = { summary: string; blueprints: Blueprint[]; model: string };

export type PlanResult = { wallets: Wallet[]; summary: string; source: "gemini" | "offline"; reason?: string };

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/$/, "");

export async function planWithAI(input: PlanRequest, timeoutMs = 25_000): Promise<PlanResult> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/api/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Planner returned ${res.status}`);
    }
    const data: PlanResponse = await res.json();
    return { wallets: planFromBlueprints(input.budget, data.blueprints), summary: data.summary, source: "gemini" };
  } catch (e) {
    console.warn("AI planner unavailable, using offline blueprint:", e);
    return {
      wallets: generatePlan(input.budget, input.occupation),
      summary: "",
      source: "offline",
      reason: e instanceof Error && e.name !== "AbortError" ? e.message : "The AI planner took too long",
    };
  } finally {
    clearTimeout(t);
  }
}
