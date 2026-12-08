import type { Tier } from "./services/plans.ts";

/*
 * Everything the API needs from Supabase, behind one interface. The real one
 * (supabase_store.ts) uses the service-role client; tests use an in-memory one.
 */
/** hasPassword: false for people who only sign in with Google (or another OAuth provider). */
export type AuthedUser = { id: string; email: string; hasPassword: boolean };
export type Profile = { firstName: string; lastName: string; phone: string | null };
export type Subscription = {
  userId: string;
  tier: Exclude<Tier, "Junior">;
  status: "active" | "non-renewing" | "attention" | "cancelled";
  planCode: string | null;
  customerCode: string | null;
  subscriptionCode: string | null;
  emailToken: string | null;
  currentPeriodEnd: Date | null;
};
export type Membership = { memberId: string; publicVerify: boolean; createdAt: Date };
export type Payment = { reference: string; userId: string; tier: string; amount: number; currency: string; status: "pending" | "success" | "failed" | "abandoned"; paidAt: Date | null };

export interface Store {
  /** The user behind a Supabase access token, or null if it isn't valid. */
  userFromToken(token: string): Promise<AuthedUser | null>;
  checkPassword(email: string, password: string): Promise<boolean>;
  deleteUser(id: string): Promise<void>;
  userIdByEmail(email: string): Promise<string | undefined>;

  getProfile(id: string): Promise<Profile | null>;
  updateProfile(id: string, patch: Partial<Profile>): Promise<Profile>;

  getSubscription(userId: string): Promise<Subscription | undefined>;
  findSubscriptionUser(by: { customerCode?: string; subscriptionCode?: string }): Promise<string | undefined>;
  upsertSubscription(sub: Subscription): Promise<void>;
  updateSubscription(userId: string, patch: Partial<Omit<Subscription, "userId">>): Promise<void>;

  getPayment(reference: string): Promise<Payment | undefined>;
  insertPayment(p: Omit<Payment, "status" | "paidAt" | "currency"> & Partial<Pick<Payment, "status" | "paidAt" | "currency">>): Promise<void>;
  updatePayment(reference: string, patch: Partial<Pick<Payment, "status" | "paidAt">>): Promise<void>;

  /** True the first time an event id is seen. */
  recordWebhook(id: string, event: string): Promise<boolean>;
  forgetWebhook(id: string): Promise<void>;

  /** The user's membership, made (with a new unique ID) the first time; `tier` starts its history. */
  claimMembership(userId: string, tier: Tier): Promise<Membership>;
  getMembership(userId: string): Promise<Membership | undefined>;
  findMembership(memberId: string): Promise<(Membership & { userId: string }) | undefined>;
  setMembershipVisibility(userId: string, publicVerify: boolean): Promise<void>;
  /** Plan changes, newest first. */
  tierHistory(userId: string): Promise<{ tier: Tier; at: Date }[]>;
  addTierHistory(userId: string, tier: Tier): Promise<void>;

  /** Stores live exchange rates (units per 1 USD) for the database's allocation-limit check. */
  saveFxRates(rates: Record<string, number>): Promise<void>;

  /** Counts one AI request today and returns today's count. */
  takeAiQuota(userId: string, kind: "plan" | "coach"): Promise<number>;
  /** Counts one hit for `key` in the current window; returns the hits so far. */
  takeRateLimit(key: string, windowSeconds: number): Promise<number>;
}
