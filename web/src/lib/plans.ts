export type PlanTier = "Junior" | "Senior" | "Manager" | "Partner";

export const PLANS: { tier: PlanTier; title: string; price: string; per?: string; cap: string; capValue: number; perks: string[] }[] = [
  {
    tier: "Junior",
    title: "The Rising Star",
    price: "Free",
    per: "forever",
    cap: "₦500,000",
    capValue: 500_000,
    perks: ["Unlimited wallet creation", "Income & expense tracking", "Goals & basic insights", "30-Day Money Discipline Journey", "Basic RF AI assistance"],
  },
  {
    tier: "Senior",
    title: "The Money Achiever",
    price: "₦3,000",
    per: "/month",
    cap: "₦10,000,000",
    capValue: 10_000_000,
    perks: ["Everything in Junior", "Achievement Vault & digital trophies", "Advanced RF AI assistance", "Multi-currency accounts"],
  },
  {
    tier: "Manager",
    title: "The Wealth Strategist",
    price: "₦5,000",
    per: "/month",
    cap: "₦100,000,000",
    capValue: 100_000_000,
    perks: ["Everything in Senior", "Dedicated business profiles", "Quarterly reports", "Mastermind Challenge"],
  },
  {
    tier: "Partner",
    title: "The Legacy Circle",
    price: "₦10,000",
    per: "/month",
    cap: "Unlimited",
    capValue: Number.POSITIVE_INFINITY,
    perks: ["Unlimited active allocation", "Collaborative family management", "Private leaderboards", "Priority support"],
  },
];
