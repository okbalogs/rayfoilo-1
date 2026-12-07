"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Membership } from "./api";

/*
 * The member's card, fetched from the server (the only place IDs are made) and kept in
 * memory so the dashboard and the Membership page share one request.
 */
let cache: Membership | null | undefined;

export function useMembership() {
  const [m, setM] = useState<Membership | null | undefined>(cache);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      cache = await api.getMembership();
      setM(cache);
      setError("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load your membership.");
    }
  }, []);

  useEffect(() => {
    // Fetching on mount; state updates once the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const set = (next: Membership | null) => {
    cache = next;
    setM(next);
  };
  return { membership: m, error, reload: load, set };
}

/** Forget the cached card (on sign-out). */
export const clearMembershipCache = () => {
  cache = undefined;
};
