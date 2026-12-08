"use client";

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { api, ApiError, hasSession, type VaultData } from "./api";
import { applyRates } from "./currency";
import { hashOf, syncedData, useStore } from "./store";
import { undoExcessFunding } from "./limits";
import type { PlanTier } from "./plans";
import type { Account, State } from "./types";

/*
 * Keeps this device and the server in step.
 *  - After sign-in or launch: refresh the profile and plan, then pull.
 *  - After any change to accounts: push, debounced, naming the version it was based on.
 *  - On a conflict (another device wrote first), the server copy wins.
 *  - Offline: changes stay local and go up on the next focus, resume or change.
 */
export function useCloudSync() {
  const { state, actions } = useStore();
  const ref = useRef<State>(state);
  useEffect(() => {
    ref.current = state;
  });
  const busy = useRef(false);
  /** Set after undoing funding for the plan limit, so a second refusal falls back to the saved copy. */
  const limitRetry = useRef(false);
  const signedIn = state.hydrated && !!state.user && hasSession();

  const localHash = useMemo(() => hashOf(syncedData(state)), [state]);
  const dirty = signedIn && localHash !== state.sync.hash;

  const onAuthError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        actions.signOut({ local: true });
        return true;
      }
      return false;
    },
    [actions],
  );

  const push = useCallback(async () => {
    const s = ref.current;
    const data = syncedData(s);
    const hash = hashOf(data);
    if (busy.current || hash === s.sync.hash) return;
    busy.current = true;
    try {
      const r = await api.putVault(s.sync.version, data);
      actions.markSynced(r.version, hash);
      limitRetry.current = false;
    } catch (e) {
      if (e instanceof ApiError && e.code === "version_conflict") {
        actions.applyRemote((e.extra.data as VaultData) ?? { accounts: [], activeId: null }, Number(e.extra.version) || 0);
        actions.notify("Updated with changes from your other device.", "info");
      } else if (e instanceof ApiError && e.code === "allocation_limit") {
        // The server refused wallet money beyond the plan's limit (this device had an out-of-date plan,
        // e.g. it lapsed while offline). Keep everything else and undo only the unsaved funding that
        // went over; if that isn't enough, or was already tried, go back to the saved copy.
        const saved = (e.extra.data as VaultData) ?? { accounts: [], activeId: null };
        const tier = (e.extra.tier as PlanTier) ?? "Junior";
        const ids = new Set(((saved.accounts as Account[]) ?? []).flatMap((a) => a.transactions?.map((t) => t.id) ?? []));
        const trial = limitRetry.current ? null : undoExcessFunding(structuredClone(ref.current.accounts), ids, tier);
        if (trial?.under && trial.undone > 0) {
          limitRetry.current = true;
          actions.undoOverLimit(ids, tier);
        } else {
          limitRetry.current = false;
          actions.applyRemote(saved, Number(e.extra.version) || 0);
          actions.notify(`Your ${tier} plan's allocation limit stopped the last change to your wallets, so your last saved records were restored.`, "warn");
        }
        api.me().then((me) => actions.setBilling(me.plan)).catch(() => {});
      } else if (!onAuthError(e)) console.warn("Sync push failed; will retry", e);
    } finally {
      busy.current = false;
    }
  }, [actions, onAuthError]);

  const pull = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    let pushAfter = false;
    try {
      const v = await api.getVault();
      const s = ref.current;
      const hash = hashOf(syncedData(s));
      const localDirty = hash !== s.sync.hash;
      if (v.version === s.sync.version) pushAfter = localDirty;
      else if (v.version === 0 || !v.data) {
        // Nothing on the server yet: upload what this device has (first sign-in, or data from before accounts existed).
        if (s.accounts.length) {
          actions.markSynced(0, "");
          pushAfter = true;
        } else actions.markSynced(0, hash);
      } else {
        if (localDirty && s.sync.version > 0) actions.notify("Updated with changes from your other device.", "info");
        actions.applyRemote(v.data, v.version);
      }
    } catch (e) {
      if (!onAuthError(e)) console.warn("Sync pull failed", e);
    } finally {
      busy.current = false;
    }
    if (pushAfter) await push();
  }, [actions, onAuthError, push]);

  const refresh = useCallback(async () => {
    try {
      const me = await api.me();
      actions.setUser(me.user);
      actions.setBilling(me.plan);
    } catch (e) {
      if (onAuthError(e)) return;
    }
    await pull();
  }, [actions, onAuthError, pull]);

  // Launch / sign-in.
  useEffect(() => {
    if (signedIn) void refresh();
  }, [signedIn, refresh]);

  // Local changes go up after a short pause.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => void push(), 1200);
    return () => clearTimeout(t);
  }, [dirty, localHash, push]);

  // Coming back to the app: catch up with other devices (and the plan, after a payment).
  useEffect(() => {
    if (!signedIn) return;
    const again = () => void refresh();
    const onVisible = () => document.visibilityState === "visible" && again();
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", onVisible);
    const sub = Capacitor.isNativePlatform() ? App.addListener("resume", again) : null;
    return () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", onVisible);
      sub?.then((h) => h.remove()).catch(() => {});
    };
  }, [signedIn, refresh]);

  // Live exchange rates, once per launch.
  useEffect(() => {
    if (!state.hydrated) return;
    api
      .fx()
      .then((r) => applyRates(r.rates))
      .catch(() => {});
  }, [state.hydrated]);
}
