"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { uid } from "./allocation";
import { useCloudSync } from "./sync";
import { clearMembershipCache } from "./membership";
import { transferKind } from "./profiles";
import { roomIn, undoExcessFunding } from "./limits";
import { idleExpired, markActive, noteIdleSignOut, readDevice, removeDevice, writeDevice } from "./device";
import { expiredOnLoad } from "./supabase";
import type { PlanTier } from "./plans";
import { money } from "./currency";

export { transferKind };
import { api, hasSession, type ServerPlan, type ServerUser, type Session, type VaultData } from "./api";
import { convert, type Currency } from "./currency";
import { PLANS } from "./plans";
import type { Detected } from "./detect";
import type { Account, CoachMsg, CoachSuggestion, Frequency, Notice, State, TxStatus, TxType, User, Wallet } from "./types";

/** Messages kept per account in the coach chat. */
export const COACH_KEEP = 40;

const KEY = "rayfolio:v3";

const initial: State = { user: null, plan: "Junior", accounts: [], activeId: null, notices: [], detected: [], mutedSources: [], billing: null, sync: { version: 0, hash: "" }, hydrated: false };

/** What is synced to the server. Bank alerts (detected, mutedSources) never leave the phone. */
export const syncedData = (s: Pick<State, "accounts" | "activeId">): VaultData => ({ accounts: s.accounts, activeId: s.activeId });

/** FNV-1a over the JSON: cheap change detection for sync. */
export function hashOf(d: VaultData) {
  const str = JSON.stringify(d);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
  return `${str.length}:${(h >>> 0).toString(36)}`;
}

const toUser = (u: ServerUser): User => ({ id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, phone: u.phone });

type Mutator = (s: State) => void;

function pushTx(acc: Account, t: { type: TxType; amount: number; label: string; walletId?: string; toWalletId?: string; status?: TxStatus; category?: string; linkId?: string }) {
  acc.seq += 1;
  acc.transactions.unshift({ id: uid("t"), seq: acc.seq, status: "Completed", at: Date.now(), ...t });
}

/** Tells the user why funding stopped at the plan's allocation limit. */
function overLimit(s: State, acc: Account, room: number) {
  const cap = PLANS.find((p) => p.tier === s.plan)?.cap ?? "";
  notify(
    s,
    room > 0
      ? `Only ${money(room, acc.currency)} more fits in your wallets on ${s.plan} (limit ${cap} across all profiles). Spend, move money back to the Main Wallet, archive a wallet or upgrade.`
      : `Your wallets are at your ${s.plan} plan's ${cap} limit. Spend, move money back to the Main Wallet, archive a wallet or upgrade to fund more.`,
    "warn",
  );
}

function notify(s: State, text: string, tone: Notice["tone"] = "info") {
  s.notices.unshift({ id: uid("n"), text, tone });
  s.notices = s.notices.slice(0, 20);
}

function active(s: State) {
  return s.accounts.find((a) => a.id === s.activeId);
}

function useStoreImpl() {
  const [state, setState] = useState<State>(initial);

  useEffect(() => {
    let next = initial;
    try {
      const raw = readDevice(KEY);
      if (raw) next = { ...initial, ...(JSON.parse(raw) as State) };
      // Signed out after 30 days without use: forget this browser's copy of the records too, unless
      // it holds changes that never reached the server (they go up when the same member signs in).
      if (expiredOnLoad && next.sync.hash === hashOf(syncedData(next))) {
        next = initial;
        removeDevice(KEY);
      }
      if (next.user && hasSession()) markActive();
      // Profiles from before accounts existed have no session: sign in again (their data is kept and uploaded on first sign-in).
      if (next.user && !hasSession()) next = { ...next, user: null };
    } catch {
      /* corrupted storage — start fresh */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setState({ ...next, hydrated: true });
  }, []);

  useEffect(() => {
    // Only persist once hydrated, otherwise the empty initial state would
    // overwrite saved data before it has been read.
    if (!state.hydrated) return;
    const { hydrated: _h, ...persist } = state;
    void _h;
    writeDevice(KEY, JSON.stringify(persist));
  }, [state]);

  // Using RAYFOLIO keeps this browser signed in; coming back to a tab left idle for 30 days signs it out.
  const signedIn = state.hydrated && !!state.user;
  useEffect(() => {
    if (!signedIn) return;
    const onUse = () => {
      if (idleExpired()) {
        void api.signout().catch(() => {});
        removeDevice(KEY);
        noteIdleSignOut();
        setState({ ...initial, hydrated: true }); // the app's shell then goes to the log-in page
      } else markActive();
    };
    const onVisible = () => document.visibilityState === "visible" && onUse();
    window.addEventListener("pointerdown", onUse);
    window.addEventListener("keydown", onUse);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pointerdown", onUse);
      window.removeEventListener("keydown", onUse);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedIn]);

  const update = useCallback((fn: Mutator) => {
    setState((prev) => {
      const draft = structuredClone(prev);
      fn(draft);
      return draft;
    });
  }, []);

  const onActive = useCallback(
    (fn: (acc: Account, s: State) => void) =>
      update((s) => {
        const acc = active(s);
        if (acc) fn(acc, s);
      }),
    [update],
  );

  const actions = useMemo(
    () => ({
      /** After sign-up / sign-in. A different person on this device starts from a clean slate. */
      startSession(session: Session) {
        update((s) => {
          const sameUser = !s.user || s.user.email === session.user.email || (!s.user.id && s.sync.version === 0);
          if (!sameUser) Object.assign(s, { ...initial, hydrated: true });
          s.user = toUser(session.user);
          s.billing = session.plan;
          s.plan = session.plan.tier;
        });
        markActive();
      },
      setUser(user: ServerUser) {
        update((s) => {
          s.user = toUser(user);
        });
      },
      setBilling(plan: ServerPlan) {
        update((s) => {
          s.billing = plan;
          s.plan = plan.tier;
        });
      },
      /** Signs out and clears this device. Data stays safe on the server. */
      signOut(_opts: { local?: boolean } = {}) {
        void _opts;
        void api.signout().catch(() => {});
        clearMembershipCache();
        removeDevice(KEY);
        setState({ ...initial, hydrated: true });
      },
      resetAll() {
        void api.signout().catch(() => {});
        clearMembershipCache();
        removeDevice(KEY);
        setState({ ...initial, hydrated: true });
      },
      /** Take the server's copy (newer, or after a conflict). */
      applyRemote(data: VaultData, version: number) {
        update((s) => {
          s.accounts = (data.accounts as Account[]) ?? [];
          s.activeId = data.activeId && s.accounts.some((a) => a.id === data.activeId) ? data.activeId : (s.accounts[0]?.id ?? null);
          s.sync = { version, hash: hashOf(syncedData(s)) };
        });
      },
      /**
       * The server refused a save for the plan's allocation limit: keep this device's changes and undo
       * only the unsaved wallet funding that went over (see undoExcessFunding). `savedTxIds`: the
       * transactions already in the server's copy.
       */
      undoOverLimit(savedTxIds: Set<string>, tier: PlanTier) {
        update((s) => {
          undoExcessFunding(s.accounts, savedTxIds, tier);
          s.plan = tier;
          notify(s, `Your ${tier} plan's allocation limit was reached, so wallet funding over the limit went back to your Main Wallet. Everything else you recorded is kept.`, "warn");
        });
      },
      markSynced(version: number, hash: string) {
        update((s) => {
          s.sync = { version, hash };
        });
      },
      notify(text: string, tone: Notice["tone"] = "info") {
        update((s) => notify(s, text, tone));
      },
      createAccount(input: { name: string; kind: Account["kind"]; currency: Currency; occupation: string; budget: number; wallets: Wallet[]; context?: string[]; notes?: string; activities?: string[]; businessType?: string }) {
        const id = uid("acc");
        update((s) => {
          s.accounts.push({
            id,
            ...input,
            main: 0,
            goals: [],
            transactions: [],
            seq: 0,
            createdAt: Date.now(),
            stats: { reallocations: 0, exceptions: 0, overspends: 0, planAdjusts: 0 },
          });
          s.activeId = id;
          notify(s, `${input.name} is live with ${input.wallets.length} wallets. Deposit funds to start.`, "success");
        });
        return id;
      },
      /** Adds a message to an account's coach chat (that account even if the user switched meanwhile). */
      addCoachMsg(accountId: string, msg: Omit<CoachMsg, "id" | "at">) {
        update((s) => {
          const acc = s.accounts.find((a) => a.id === accountId);
          if (!acc) return;
          acc.coach = [...(acc.coach ?? []), { ...msg, text: msg.text.slice(0, 1500), id: uid("m"), at: Date.now() }].slice(-COACH_KEEP);
        });
      },
      setCoachSuggestion(accountId: string, msgId: string, index: number, status: CoachSuggestion["status"]) {
        update((s) => {
          const sug = s.accounts.find((a) => a.id === accountId)?.coach?.find((m) => m.id === msgId)?.actions?.[index];
          if (sug) sug.status = status;
        });
      },
      clearCoach(accountId: string) {
        update((s) => {
          const acc = s.accounts.find((a) => a.id === accountId);
          if (acc) acc.coach = [];
        });
      },
      /** Starts (or restarts) the 30-Day Money Discipline Journey on the active profile. */
      startJourney() {
        update((s) => {
          const acc = s.accounts.find((a) => a.id === s.activeId);
          if (acc) acc.journey = { startedAt: Date.now() };
        });
      },
      /** Joins the plan's challenge on the active profile, or leaves it (null). */
      setChallenge(kind: "mastermind" | "legacy" | null) {
        update((s) => {
          const acc = s.accounts.find((a) => a.id === s.activeId);
          if (acc) acc.challenge = kind ? { kind, startedAt: Date.now() } : undefined;
        });
      },
      switchAccount(id: string) {
        update((s) => {
          s.activeId = id;
        });
      },
      renameAccount(id: string, name: string) {
        update((s) => {
          const a = s.accounts.find((x) => x.id === id);
          if (a) a.name = name;
        });
      },
      removeAccount(id: string) {
        update((s) => {
          s.accounts = s.accounts.filter((a) => a.id !== id);
          if (s.activeId === id) s.activeId = s.accounts[0]?.id ?? null;
        });
      },
      deposit(amount: number, label = "Deposit to Main Wallet") {
        onActive((acc) => {
          acc.main += amount;
          pushTx(acc, { type: "inflow", amount, label, category: "Income" });
        });
      },
      /** Fund a wallet (and optionally a sub-wallet) from the Main Wallet. */
      fund(walletId: string, amount: number, subId?: string) {
        onActive((acc, s) => {
          const w = acc.wallets.find((x) => x.id === walletId);
          if (!w || amount <= 0 || amount > acc.main) return;
          const room = roomIn(acc, s.accounts, s.plan);
          if (amount > room) return overLimit(s, acc, room);
          acc.main -= amount;
          w.balance += amount;
          const sub = subId ? w.subwallets.find((x) => x.id === subId) : undefined;
          if (sub) sub.balance += amount;
          pushTx(acc, { type: "fund", amount, label: `Funded ${w.name}${sub ? ` · ${sub.name}` : ""}`, walletId });
          if (w.balance >= w.planned && w.planned > 0) notify(s, `${w.name} is fully funded. That's a job well given.`, "success");
        });
      },
      /** Auto-fund every wallet toward its plan from available Main Wallet cash. */
      fundAll() {
        onActive((acc, s) => {
          let moved = 0;
          let room = roomIn(acc, s.accounts, s.plan);
          let capped = false;
          for (const w of acc.wallets) {
            const need = Math.max(0, w.planned - w.balance);
            const amt = Math.min(need, acc.main, room);
            if (need > 0 && amt < Math.min(need, acc.main)) capped = true;
            if (amt <= 0) continue;
            room -= amt;
            acc.main -= amt;
            w.balance += amt;
            moved += amt;
            pushTx(acc, { type: "fund", amount: amt, label: `Funded ${w.name}`, walletId: w.id });
          }
          if (moved) notify(s, `Distributed funds across your wallets.`, "success");
          if (capped) overLimit(s, acc, room);
        });
      },
      /** Record spending. Returns the overspend amount (0 if within limit). */
      spend(walletId: string, amount: number, label: string, subId?: string) {
        let over = 0;
        onActive((acc) => {
          const w = acc.wallets.find((x) => x.id === walletId);
          if (!w) return;
          const before = w.balance;
          w.balance -= amount;
          const sub = subId ? w.subwallets.find((x) => x.id === subId) : undefined;
          if (sub) sub.balance -= amount;
          over = before >= amount ? 0 : amount - Math.max(0, before);
          pushTx(acc, { type: "expense", amount, label: label || `Spent from ${w.name}`, walletId, category: sub?.name ?? w.name, status: over ? "Overspend" : "Completed" });
        });
        return over;
      },
      resolveOverspend(walletId: string, amount: number, mode: "exception" | "reallocate" | "adjust" | "keep", fromId?: string) {
        onActive((acc, s) => {
          const w = acc.wallets.find((x) => x.id === walletId);
          if (!w) return;
          const last = acc.transactions.find((t) => t.walletId === walletId && t.status === "Overspend");
          if (mode === "exception") {
            acc.stats.exceptions += 1;
            if (last) last.status = "Exception";
            notify(s, `Logged as a one-off exception. Life happens.`, "info");
          } else if (mode === "reallocate" && fromId) {
            const f = acc.wallets.find((x) => x.id === fromId);
            if (!f) return;
            const amt = Math.min(amount, Math.max(0, f.balance));
            f.balance -= amt;
            w.balance += amt;
            acc.stats.reallocations += 1;
            if (last) last.status = "Completed";
            pushTx(acc, { type: "move", amount: amt, label: `Trade-off: ${f.name} → ${w.name}`, walletId: f.id, toWalletId: w.id });
            notify(s, `Conscious trade-off made. Discipline score rewarded.`, "success");
          } else if (mode === "adjust") {
            w.planned += amount;
            acc.stats.planAdjusts += 1;
            if (last) last.status = "Completed";
            notify(s, `${w.name} plan increased.`, "info");
          } else {
            acc.stats.overspends += 1;
          }
        });
      },
      move(fromId: string, toId: string, amount: number) {
        onActive((acc) => {
          const f = acc.wallets.find((x) => x.id === fromId);
          const t = acc.wallets.find((x) => x.id === toId);
          if (!f || !t || amount <= 0 || amount > f.balance) return;
          f.balance -= amount;
          t.balance += amount;
          acc.stats.reallocations += 1;
          pushTx(acc, { type: "move", amount, label: `${f.name} → ${t.name}`, walletId: fromId, toWalletId: toId });
        });
      },
      /** Send money from a wallet back to the Main Wallet. */
      unfund(walletId: string, amount: number) {
        onActive((acc) => {
          const w = acc.wallets.find((x) => x.id === walletId);
          if (!w || amount <= 0 || amount > w.balance) return;
          w.balance -= amount;
          acc.main += amount;
          pushTx(acc, { type: "move", amount, label: `${w.name} → Main Wallet`, walletId });
        });
      },
      addWallet(w: Omit<Wallet, "id" | "balance" | "subwallets">) {
        onActive((acc) => {
          acc.wallets.push({ ...w, id: uid("w"), balance: 0, subwallets: [] });
        });
      },
      updateWallet(id: string, patch: Partial<Pick<Wallet, "name" | "planned" | "icon">>) {
        onActive((acc) => {
          const w = acc.wallets.find((x) => x.id === id);
          if (w) Object.assign(w, patch);
        });
      },
      /** Puts a wallet away with its balance and records; it no longer counts toward the limit. */
      archiveWallet(id: string) {
        onActive((acc, s) => {
          const w = acc.wallets.find((x) => x.id === id);
          if (!w) return;
          acc.wallets = acc.wallets.filter((x) => x.id !== id);
          acc.archived = [...(acc.archived ?? []), w];
          notify(s, `${w.name} archived. Its records are kept; restore it any time.`, "info");
        });
      },
      restoreWallet(id: string) {
        onActive((acc, s) => {
          const w = acc.archived?.find((x) => x.id === id);
          if (!w) return;
          const room = roomIn(acc, s.accounts, s.plan);
          if (Math.max(0, w.balance) > room) return overLimit(s, acc, room);
          acc.archived = acc.archived!.filter((x) => x.id !== id);
          acc.wallets.push(w);
        });
      },
      deleteWallet(id: string) {
        onActive((acc) => {
          const w = acc.wallets.find((x) => x.id === id);
          if (!w) return;
          acc.main += Math.max(0, w.balance);
          acc.wallets = acc.wallets.filter((x) => x.id !== id);
        });
      },
      addSubwallet(walletId: string, name: string, planned: number) {
        onActive((acc) => {
          acc.wallets.find((x) => x.id === walletId)?.subwallets.push({ id: uid("s"), name, planned, balance: 0 });
        });
      },
      addGoal(g: { name: string; icon: string; target: number; frequency: Frequency }) {
        onActive((acc) => {
          acc.goals.push({ ...g, id: uid("g"), saved: 0 });
        });
      },
      contribute(goalId: string, amount: number, fromWalletId?: string) {
        onActive((acc, s) => {
          const g = acc.goals.find((x) => x.id === goalId);
          if (!g || amount <= 0) return;
          if (fromWalletId) {
            const w = acc.wallets.find((x) => x.id === fromWalletId);
            if (!w || w.balance < amount) return;
            w.balance -= amount;
          } else {
            if (acc.main < amount) return;
            acc.main -= amount;
          }
          g.saved += amount;
          pushTx(acc, { type: "goal", amount, label: `Saved toward ${g.name}`, walletId: fromWalletId });
          if (g.saved >= g.target) notify(s, `🎯 ${g.name} reached! Celebrate, then set the next one.`, "success");
        });
      },
      deleteGoal(id: string) {
        onActive((acc) => {
          const g = acc.goals.find((x) => x.id === id);
          if (g) acc.main += g.saved;
          acc.goals = acc.goals.filter((x) => x.id !== id);
        });
      },
      exchange(fromId: string, toId: string, amount: number) {
        update((s) => {
          const f = s.accounts.find((a) => a.id === fromId);
          const t = s.accounts.find((a) => a.id === toId);
          if (!f || !t || f.id === t.id || amount <= 0 || amount > f.main) return;
          const received = Math.round(convert(amount, f.currency, t.currency) * 100) / 100;
          f.main -= amount;
          t.main += received;
          pushTx(f, { type: "exchange", amount, label: `Exchange to ${t.name} (${t.currency})` });
          pushTx(t, { type: "exchange", amount: received, label: `Exchange from ${f.name} (${f.currency})` });
          notify(s, `Exchanged into ${t.name}.`, "success");
        });
      },
      /**
       * Moves money from one profile's Main Wallet to another's. Recorded on both sides as a
       * linked transfer (e.g. an owner's withdrawal), never as spending or new income.
       */
      transferProfiles(fromId: string, toId: string, amount: number, note = "") {
        update((s) => {
          const f = s.accounts.find((a) => a.id === fromId);
          const t = s.accounts.find((a) => a.id === toId);
          if (!f || !t || f.id === t.id || amount <= 0 || amount > f.main) return;
          const received = f.currency === t.currency ? amount : Math.round(convert(amount, f.currency, t.currency) * 100) / 100;
          const kind = transferKind(f, t);
          const linkId = uid("x");
          const extra = note.trim() ? ` · ${note.trim().slice(0, 40)}` : "";
          f.main -= amount;
          t.main += received;
          pushTx(f, { type: "transfer", amount, label: `${kind} to ${t.name}${extra}`, category: kind, linkId });
          pushTx(t, { type: "transfer", amount: received, label: `${kind} from ${f.name}${extra}`, category: kind, linkId });
          notify(s, `${kind}: ${f.name} → ${t.name}.`, "success");
        });
      },
      deleteTx(id: string) {
        onActive((acc) => {
          acc.transactions = acc.transactions.filter((t) => t.id !== id);
        });
      },
      /** Queue detected bank alerts (de-duplicated against what is already waiting). */
      addDetected(items: Detected[]) {
        if (!items.length) return;
        update((s) => {
          const have = new Set(s.detected.map((d) => d.id));
          const fresh = items.filter((d) => !have.has(d.id) && !s.mutedSources.includes(d.pkg));
          if (!fresh.length) return;
          s.detected = [...fresh, ...s.detected].slice(0, 100);
          notify(s, fresh.length === 1 ? `Detected ${fresh[0].direction === "debit" ? "a payment" : "money in"} from ${fresh[0].source}. Confirm it to keep your wallets accurate.` : `Detected ${fresh.length} transactions from your bank alerts.`, "info");
        });
      },
      /** Remove a detection once it is recorded or dismissed. */
      dropDetected(id: string) {
        update((s) => {
          s.detected = s.detected.filter((d) => d.id !== id);
        });
      },
      muteSource(pkg: string) {
        update((s) => {
          if (!s.mutedSources.includes(pkg)) s.mutedSources.push(pkg);
          s.detected = s.detected.filter((d) => d.pkg !== pkg);
        });
      },
      unmuteSource(pkg: string) {
        update((s) => {
          s.mutedSources = s.mutedSources.filter((p) => p !== pkg);
        });
      },
      dismissNotices() {
        update((s) => {
          s.notices = [];
        });
      },
    }),
    [update, onActive],
  );

  return { state, account: active(state), actions };
}

type Store = ReturnType<typeof useStoreImpl>;
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const store = useStoreImpl();
  return (
    <Ctx.Provider value={store}>
      <CloudSync />
      {children}
    </Ctx.Provider>
  );
}

function CloudSync() {
  useCloudSync();
  return null;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}
