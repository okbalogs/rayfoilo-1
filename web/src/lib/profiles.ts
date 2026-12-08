import type { Account } from "./types";

/** One profile's recorded position. Transfers between profiles are neither income nor spending. */
export function position(a: Account) {
  const inWallets = a.wallets.reduce((s, w) => s + Math.max(0, w.balance), 0);
  const sum = (type: string) => a.transactions.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  return { funds: a.main + inWallets, income: sum("inflow"), spending: sum("expense"), budget: a.budget };
}

/** How money moving between two of the user's profiles is classified (master AI script, section 5). */
export function transferKind(from: Pick<Account, "kind">, to: Pick<Account, "kind">) {
  if (from.kind === "Business" && to.kind === "Personal") return "Owner's withdrawal";
  if (from.kind === "Personal" && to.kind === "Business") return "Owner's capital";
  return "Internal transfer";
}
