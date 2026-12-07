import { ICON_KEYS, WALLET_PALETTE } from "./allocation";
import { money } from "./currency";
import type { Account, Frequency } from "./types";
import { transferKind } from "./profiles";

/*
 * Changes the AI coach can suggest. The coach never changes anything itself: each
 * suggestion is checked here against the current account and only runs when the user
 * taps Apply.
 */
export type CoachAction =
  | { type: "create_wallet"; name: string; icon: string; amount: number }
  | { type: "move"; from: string; to: string; amount: number }
  | { type: "set_plan"; name: string; amount: number }
  | { type: "create_goal"; name: string; amount: number; frequency: Frequency }
  | { type: "record_income"; name: string; amount: number }
  | { type: "record_expense"; from: string; name: string; amount: number }
  | { type: "transfer_profile"; to: string; name: string; amount: number };

export const MAIN = "Main Wallet";

type Store = {
  fund: (walletId: string, amount: number) => void;
  unfund: (walletId: string, amount: number) => void;
  move: (fromId: string, toId: string, amount: number) => void;
  addWallet: (w: { name: string; icon: string; color: string; planned: number }) => void;
  updateWallet: (id: string, patch: { planned: number }) => void;
  addGoal: (g: { name: string; icon: string; target: number; frequency: Frequency }) => void;
  deposit: (amount: number, label?: string) => void;
  spend: (walletId: string, amount: number, label: string) => number;
  transferProfiles: (fromId: string, toId: string, amount: number, note?: string) => void;
};

const norm = (s: string) => s.trim().toLowerCase();
const isMain = (s: string) => ["main wallet", "main"].includes(norm(s));
const find = (acc: Account, name: string) => acc.wallets.find((w) => norm(w.name) === norm(name));

export type Checked = { label: string; detail?: string; error?: string; run?: (store: Store) => void };

/** Describes an action and checks it can run on this account right now. */
export function check(a: CoachAction, acc: Account, all: Account[] = []): Checked {
  const m = (n: number) => money(n, acc.currency);
  switch (a.type) {
    case "create_wallet": {
      const label = `Create wallet "${a.name}"`;
      const detail = `Planned ${m(a.amount)} a month`;
      if (find(acc, a.name) || isMain(a.name)) return { label, detail, error: "A wallet with this name already exists." };
      const icon = (ICON_KEYS as readonly string[]).includes(a.icon) ? a.icon : "wallet";
      return { label, detail, run: (s) => s.addWallet({ name: a.name, icon, color: WALLET_PALETTE[acc.wallets.length % WALLET_PALETTE.length], planned: a.amount }) };
    }
    case "move": {
      const label = `Move ${m(a.amount)}`;
      const detail = `${isMain(a.from) ? MAIN : a.from} → ${isMain(a.to) ? MAIN : a.to}`;
      const from = isMain(a.from) ? null : find(acc, a.from);
      const to = isMain(a.to) ? null : find(acc, a.to);
      if ((!isMain(a.from) && !from) || (!isMain(a.to) && !to)) return { label, detail, error: `No wallet called "${!isMain(a.from) && !from ? a.from : a.to}".` };
      if (!from && !to) return { label, detail, error: "Nothing to move." };
      const available = from ? from.balance : acc.main;
      if (a.amount > available) return { label, detail, error: `${from?.name ?? MAIN} only has ${m(Math.max(0, available))}.` };
      if (from && to) return { label, detail, run: (s) => s.move(from.id, to.id, a.amount) };
      if (to) return { label, detail, run: (s) => s.fund(to.id, a.amount) };
      return { label, detail, run: (s) => s.unfund(from!.id, a.amount) };
    }
    case "set_plan": {
      const w = find(acc, a.name);
      const label = `Change "${w?.name ?? a.name}" plan`;
      if (!w) return { label, error: `No wallet called "${a.name}".` };
      return { label, detail: `${m(w.planned)} → ${m(a.amount)} a month`, run: (s) => s.updateWallet(w.id, { planned: a.amount }) };
    }
    case "create_goal": {
      const label = `Create goal "${a.name}"`;
      const detail = `Target ${m(a.amount)} · ${a.frequency}`;
      if (acc.goals.some((g) => norm(g.name) === norm(a.name))) return { label, detail, error: "A goal with this name already exists." };
      return { label, detail, run: (s) => s.addGoal({ name: a.name, icon: "target", target: a.amount, frequency: a.frequency }) };
    }
    case "record_income": {
      return { label: `Record income ${m(a.amount)}`, detail: `${a.name} → ${MAIN}`, run: (s) => s.deposit(a.amount, a.name) };
    }
    case "transfer_profile": {
      const to = all.find((x) => x.id !== acc.id && norm(x.name) === norm(a.to));
      const label = `${to ? transferKind(acc, to) : "Transfer"} ${m(a.amount)}`;
      const detail = `${acc.name} → ${to?.name ?? a.to}${a.name ? ` · ${a.name}` : ""}`;
      if (!to) return { label, detail, error: `You don't have a profile called "${a.to}".` };
      if (a.amount > acc.main) return { label, detail, error: `${MAIN} only has ${m(Math.max(0, acc.main))}.` };
      return { label, detail, run: (s) => s.transferProfiles(acc.id, to.id, a.amount, a.name) };
    }
    case "record_expense": {
      const w = find(acc, a.from);
      const label = `Record spending ${m(a.amount)}`;
      const detail = `${a.name} · from ${w?.name ?? a.from}`;
      if (!w) return { label, detail, error: `No wallet called "${a.from}".` };
      // Spending past the balance is allowed: it shows up as an overspend to resolve, like a manual entry.
      const over = a.amount > w.balance ? ` (${m(a.amount - Math.max(0, w.balance))} over plan)` : "";
      return { label, detail: detail + over, run: (s) => void s.spend(w.id, a.amount, a.name) };
    }
  }
}
