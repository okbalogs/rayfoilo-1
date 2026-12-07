import type { CoachAction } from "./coachActions";
import type { Currency } from "./currency";
import type { Detected } from "./detect";
import type { ServerPlan } from "./api";
import type { PlanTier } from "./plans";

/*
 * Data model. Kept date-free on purpose, as in the original RAYFOLIO
 * specification: transactions carry a status, goals carry a contribution
 * frequency, and ordering comes from insertion order (`seq`).
 */

export type SubWallet = { id: string; name: string; planned: number; balance: number };

export type Wallet = {
  id: string;
  name: string;
  icon: string;
  color: string;
  planned: number;
  balance: number;
  subwallets: SubWallet[];
  /** Why the AI planner suggested this wallet (onboarding only). */
  reason?: string;
};

/** "transfer": money moved between the user's own profiles (never income or spending). */
export type TxType = "inflow" | "expense" | "fund" | "move" | "goal" | "exchange" | "transfer";
export type TxStatus = "Completed" | "Pending" | "Exception" | "Overspend";

export type Transaction = {
  id: string;
  seq: number;
  type: TxType;
  amount: number;
  label: string;
  walletId?: string;
  toWalletId?: string;
  category?: string;
  status: TxStatus;
  /** Both sides of a transfer between profiles share this id. */
  linkId?: string;
  /** When it was recorded (ms). Older records have none; streaks, the Journey and Wrapped use only dated ones. */
  at?: number;
  /** Made by RAYFOLIO, not the member (e.g. funding undone at the plan limit); never counts toward achievements. */
  system?: boolean;
};

export type Frequency = "Weekly" | "Bi-Weekly" | "Monthly" | "Milestone Pace";

export type Goal = { id: string; name: string; icon: string; target: number; saved: number; frequency: Frequency };

export type CoachSuggestion = { action: CoachAction; status: "pending" | "applied" | "dismissed" };
/** One message in an account's AI coach chat (kept with the account, so it syncs). */
export type CoachMsg = { id: string; who: "me" | "ai"; text: string; actions?: CoachSuggestion[]; at: number };

export type Account = {
  id: string;
  name: string;
  kind: "Personal" | "Business";
  currency: Currency;
  occupation: string;
  budget: number;
  main: number;
  wallets: Wallet[];
  goals: Goal[];
  transactions: Transaction[];
  seq: number;
  /** What the user told the AI planner when creating this account (reused for new accounts). */
  context?: string[];
  notes?: string;
  /** What the user does (several allowed) and, for business owners, their business in their own words. */
  activities?: string[];
  businessType?: string;
  /** Wallets put away: kept with their records, out of plans and the allocation limit. */
  archived?: Wallet[];
  /** The AI coach conversation for this account, newest last (capped). */
  coach?: CoachMsg[];
  /** When the profile was created (ms); missing on older profiles. */
  createdAt?: number;
  /** The 30-Day Money Discipline Journey, once started. */
  journey?: { startedAt: number };
  /** The plan challenge the user joined (Mastermind: Manager, Legacy: Partner). */
  challenge?: { kind: "mastermind" | "legacy"; startedAt: number };
  /** behaviour counters feeding the discipline score */
  stats: { reallocations: number; exceptions: number; overspends: number; planAdjusts: number };
};

export type User = { id?: string; firstName: string; lastName: string; email: string; phone?: string };

export type Notice = { id: string; text: string; tone: "info" | "success" | "warn" };

export type State = {
  user: User | null;
  plan: PlanTier;
  accounts: Account[];
  activeId: string | null;
  notices: Notice[];
  /** Transactions detected from bank alerts on Android, waiting for the user to confirm. */
  detected: Detected[];
  /** Android packages the user asked us to stop reading. */
  mutedSources: string[];
  /** The plan as the server sees it (Paystack subscription). `plan` mirrors its tier. */
  billing: ServerPlan | null;
  /** Cloud sync of accounts: the server version last seen and a hash of what it holds. */
  sync: { version: number; hash: string };
  hydrated: boolean;
};
