import { createClient } from "@supabase/supabase-js";
import { authStorage, expireIfIdle } from "./device";

/*
 * Supabase client for the website and the Android app. The publishable (anon)
 * key is public by design: Row Level Security decides what each user can read
 * and write.
 */
export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321").replace(/\/$/, "");
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/** Where the session is kept on the device (read synchronously by the store). */
export const AUTH_STORAGE_KEY = "rayfolio:auth";

// 30 days without use on the website: sign out before the client reads the login.
export const expiredOnLoad = expireIfIdle(AUTH_STORAGE_KEY);

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY || "missing-key", {
  auth: {
    storageKey: AUTH_STORAGE_KEY,
    // localStorage, or sessionStorage when "Keep me signed in" is unticked (see device.ts).
    storage: authStorage,
    persistSession: true,
    autoRefreshToken: true,
    // Email confirmation and password-reset links land on the website with the session in the URL.
    detectSessionInUrl: true,
  },
});

/** The website, used in confirmation and reset emails. In the app, the deployed site. */
export function siteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (process.env.NEXT_PUBLIC_NATIVE === "1") return configured || "http://localhost:3000";
  return typeof window === "undefined" ? configured || "" : window.location.origin;
}
