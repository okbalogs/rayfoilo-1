import type { Wallet } from "./types";

export const uid = (p = "id") => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export type Blueprint = { name: string; icon: string; color: string; pct: number; subs: [string, number][]; reason?: string };

/** Flat palette used for wallets, in order. */
export const WALLET_PALETTE = ["#00E599", "#7CD9DB", "#C4F27A", "#FFD23F", "#FFAB8A", "#9AD4FF", "#9DF0CF"];

/** Icon keys the UI can draw (see ICONS in components/ui.tsx). */
export const ICON_KEYS = ["home", "food", "bus", "book", "data", "piggy", "sparkles", "shield", "laptop", "chart", "receipt", "megaphone", "users", "car", "leaf", "wallet", "bank", "cart", "heart", "gift", "pill", "target", "plane", "grad", "gem"] as const;

/*
 * Occupation archetypes for the 2-question AI allocation (budget + occupation).
 * The offline engine matches the occupation text against keywords and scales
 * the archetype to the budget, always summing to exactly 100%.
 */
const ARCHETYPES: { key: string; match: RegExp; label: string; wallets: Blueprint[] }[] = [
  {
    key: "student",
    label: "Student",
    match: /student|undergrad|corper|nysc|intern|school|apprentice/i,
    wallets: [
      { name: "Food & Feeding", icon: "food", color: "#00E599", pct: 35, subs: [["Groceries", 60], ["Eating out", 40]] },
      { name: "Transport", icon: "bus", color: "#7CD9DB", pct: 15, subs: [["Campus rides", 70], ["Travel home", 30]] },
      { name: "Data & Study", icon: "book", color: "#C4F27A", pct: 20, subs: [["Data bundles", 55], ["Books & printing", 45]] },
      { name: "Savings", icon: "piggy", color: "#9DF0CF", pct: 15, subs: [["Emergency", 60], ["Target save", 40]] },
      { name: "Lifestyle", icon: "sparkles", color: "#FFD23F", pct: 15, subs: [["Outings", 60], ["Personal care", 40]] },
    ],
  },
  {
    key: "business",
    label: "Business owner",
    match: /business|trader|founder|ceo|entrepreneur|shop|vendor|merchant|owner/i,
    wallets: [
      { name: "Operations", icon: "cart", color: "#7CD9DB", pct: 35, subs: [["Stock & supplies", 60], ["Logistics", 40]] },
      { name: "Tax Reserve", icon: "receipt", color: "#FFD23F", pct: 15, subs: [["VAT", 50], ["Income tax", 50]] },
      { name: "Marketing & Sales", icon: "megaphone", color: "#FFAB8A", pct: 15, subs: [["Ads", 60], ["Promotions", 40]] },
      { name: "Owner's Pay", icon: "home", color: "#00E599", pct: 20, subs: [["Household", 70], ["Personal", 30]] },
      { name: "Working Capital Buffer", icon: "bank", color: "#9DF0CF", pct: 15, subs: [["Emergency", 100]] },
    ],
  },
  {
    key: "freelance",
    label: "Freelancer / Creative",
    match: /freelanc|designer|developer|engineer|creator|writer|artist|photograph|consult|remote|tech/i,
    wallets: [
      { name: "Essentials", icon: "home", color: "#00E599", pct: 40, subs: [["Rent", 50], ["Food", 35], ["Utilities", 15]] },
      { name: "Tools & Software", icon: "laptop", color: "#7CD9DB", pct: 10, subs: [["Subscriptions", 60], ["Gear fund", 40]] },
      { name: "Tax & Irregular Income Buffer", icon: "shield", color: "#FFD23F", pct: 20, subs: [["Tax", 40], ["Dry-month buffer", 60]] },
      { name: "Future & Investments", icon: "chart", color: "#C4F27A", pct: 20, subs: [["Investments", 60], ["Emergency", 40]] },
      { name: "Lifestyle", icon: "sparkles", color: "#FFAB8A", pct: 10, subs: [["Leisure", 100]] },
    ],
  },
  {
    key: "health",
    label: "Healthcare worker",
    match: /nurse|doctor|pharm|health|medic|lab|clinic/i,
    wallets: [
      { name: "Essentials & Needs", icon: "cart", color: "#00E599", pct: 45, subs: [["Rent", 45], ["Food", 40], ["Utilities", 15]] },
      { name: "Transport & Shifts", icon: "car", color: "#7CD9DB", pct: 15, subs: [["Fuel / rides", 80], ["Maintenance", 20]] },
      { name: "Family Support", icon: "heart", color: "#FFD23F", pct: 10, subs: [["Dependants", 100]] },
      { name: "Future & Savings", icon: "piggy", color: "#C4F27A", pct: 20, subs: [["Emergency", 50], ["Exams & courses", 50]] },
      { name: "Wellbeing", icon: "leaf", color: "#FFAB8A", pct: 10, subs: [["Rest & leisure", 100]] },
    ],
  },
];

const DEFAULT: Blueprint[] = [
  { name: "Essentials & Needs", icon: "cart", color: "#00E599", pct: 50, subs: [["Rent", 40], ["Food", 40], ["Transport", 20]] },
  { name: "Future Goals & Savings", icon: "piggy", color: "#C4F27A", pct: 20, subs: [["Emergency", 60], ["Goals", 40]] },
  { name: "Lifestyle & Wants", icon: "sparkles", color: "#FFAB8A", pct: 20, subs: [["Leisure", 60], ["Shopping", 40]] },
  { name: "Buffer Reserve", icon: "shield", color: "#FFD23F", pct: 10, subs: [["Unexpected", 100]] },
];

export const OCCUPATION_SUGGESTIONS = ["Student", "Software Developer", "Nurse", "Business Owner", "Civil Servant", "Freelance Designer"];
export const BUDGET_SUGGESTIONS = [50_000, 150_000, 300_000, 500_000];

export function archetypeFor(occupation: string) {
  return ARCHETYPES.find((a) => a.match.test(occupation));
}

/** Split `total` across weights so the parts are integers that sum exactly to total. */
export function split(total: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; rest > 0; k = (k + 1) % out.length, rest--) out[order[k][1]]++;
  return out;
}

/** `makeId` lets render-time callers (the landing calculator) use deterministic ids. */
export function generatePlan(budget: number, occupation: string, makeId: (prefix: string) => string = uid): Wallet[] {
  return planFromBlueprints(budget, archetypeFor(occupation)?.wallets ?? DEFAULT, makeId);
}

/** Turn percentage blueprints (offline archetypes or Gemini's answer) into wallets whose amounts sum exactly to the budget. */
export function planFromBlueprints(budget: number, bp: Blueprint[], makeId: (prefix: string) => string = uid): Wallet[] {
  const amounts = split(budget, bp.map((b) => Math.max(1, b.pct)));
  return bp.map((b, i) => {
    const subAmounts = b.subs.length ? split(amounts[i], b.subs.map((s) => Math.max(1, s[1]))) : [];
    return {
      id: makeId("w"),
      name: b.name,
      icon: b.icon,
      color: b.color,
      planned: amounts[i],
      balance: 0,
      ...(b.reason ? { reason: b.reason } : {}),
      subwallets: b.subs.map(([name], j) => ({ id: makeId("s"), name, planned: subAmounts[j], balance: 0 })),
    };
  });
}

export type Validation = {
  ok: boolean;
  allocated: number;
  diff: number;
  checks: { label: string; ok: boolean; detail: string }[];
};

export function validatePlan(budget: number, wallets: Wallet[]): Validation {
  const allocated = wallets.reduce((a, w) => a + w.planned, 0);
  const diff = budget - allocated;
  const names = wallets.map((w) => w.name.trim().toLowerCase());
  const unique = new Set(names).size === names.length && names.every(Boolean);
  const subsOk = wallets.every((w) => w.subwallets.reduce((a, s) => a + s.planned, 0) <= w.planned);
  const positive = wallets.every((w) => w.planned > 0);
  const checks = [
    { label: "Exact budget match", ok: diff === 0, detail: diff === 0 ? "Every naira has a job" : diff > 0 ? `${diff.toLocaleString()} unassigned` : `${(-diff).toLocaleString()} over budget` },
    { label: "Unique wallet names", ok: unique, detail: unique ? "No duplicates" : "Rename duplicate or empty wallets" },
    { label: "Sub-wallet limits", ok: subsOk, detail: subsOk ? "Sub-wallets fit their parents" : "A sub-wallet total exceeds its wallet" },
    { label: "Funded jobs", ok: positive, detail: positive ? "Each wallet has an amount" : "Remove or fund empty wallets" },
  ];
  return { ok: checks.every((c) => c.ok), allocated, diff, checks };
}

export const JUNIOR_CAP = 500_000;
