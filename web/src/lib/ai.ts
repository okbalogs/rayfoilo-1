import { generatePlan, planFromBlueprints } from "./allocation";
import { api, ApiError } from "./api";
import type { Currency } from "./currency";
import type { Wallet } from "./types";

/*
 * Client side of the AI planner: the RAYFOLIO API asks Grok (xAI). If the API
 * or Grok is unavailable, the offline archetype engine takes over so
 * onboarding never dead-ends.
 */

export type PlanRequest = {
  budget: number;
  currency: Currency;
  occupation: string;
  activities?: string[];
  businessType?: string;
  /** Quick facts picked from chips, e.g. "Pays rent", "Supports family". */
  context?: string[];
  /** Free text from the user. */
  notes?: string;
  /** The account being planned. */
  account?: { name: string; kind: "Personal" | "Business" };
  /** The user's existing accounts, so a new plan complements them. */
  otherAccounts?: { name: string; kind: "Personal" | "Business"; occupation: string; currency: string; budget: number; wallets: string[] }[];
};

export type PlanResult = { wallets: Wallet[]; summary: string; source: "ai" | "offline"; reason?: string };

export async function planWithAI(input: PlanRequest): Promise<PlanResult> {
  try {
    const data = await api.aiPlan(input);
    return { wallets: planFromBlueprints(input.budget, data.blueprints), summary: data.summary, source: "ai" };
  } catch (e) {
    console.warn("AI planner unavailable, using offline blueprint:", e);
    return { wallets: generatePlan(input.budget, input.occupation), summary: "", source: "offline", reason: e instanceof ApiError ? e.message : "The AI planner is unavailable" };
  }
}
