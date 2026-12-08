/*
 * How long this browser stays signed in.
 *  - "Keep me signed in" (the default): the login and the records stay in localStorage.
 *    Unticked (for shared computers): both live in sessionStorage and are forgotten when
 *    the browser closes. The records are safe on the server either way.
 *  - On the website, 30 days without using RAYFOLIO signs this browser out.
 * The phone app always stays signed in, like other phone apps.
 */

export const NATIVE = process.env.NEXT_PUBLIC_NATIVE === "1";
export const IDLE_LIMIT_MS = 30 * 86_400_000;
const REMEMBER_KEY = "rayfolio:remember";
const ACTIVE_KEY = "rayfolio:lastActive";
const IDLE_NOTE_KEY = "rayfolio:signedOutIdle";
/** Activity is written at most this often. */
const MARK_EVERY_MS = 3_600_000;

const browser = () => typeof window !== "undefined" && typeof localStorage !== "undefined";

export function rememberMe() {
  if (NATIVE || !browser()) return true;
  return localStorage.getItem(REMEMBER_KEY) !== "0";
}

export function setRememberMe(on: boolean) {
  if (!browser()) return;
  localStorage.setItem(REMEMBER_KEY, on ? "1" : "0");
}

/** Where this device keeps the login and the records right now. */
export function deviceStorage(): Storage {
  return rememberMe() ? localStorage : sessionStorage;
}

/** Reads a key from wherever it is (the current session first). */
export const readDevice = (key: string) => (browser() ? (sessionStorage.getItem(key) ?? localStorage.getItem(key)) : null);

/** Writes a key to the right place and removes it from the other. */
export function writeDevice(key: string, value: string) {
  if (!browser()) return;
  const keep = deviceStorage();
  keep.setItem(key, value);
  (keep === localStorage ? sessionStorage : localStorage).removeItem(key);
}

export function removeDevice(key: string) {
  if (!browser()) return;
  localStorage.removeItem(key);
  sessionStorage.removeItem(key);
}

/** Storage for the Supabase client, following "Keep me signed in". */
export const authStorage = { getItem: readDevice, setItem: writeDevice, removeItem: removeDevice };

/** True when this browser hasn't been used for 30 days (never on the phone app). */
export function idleExpired(now = Date.now()) {
  if (NATIVE || !browser()) return false;
  const last = Number(localStorage.getItem(ACTIVE_KEY) || 0);
  return last > 0 && now - last > IDLE_LIMIT_MS;
}

/** Records that the member is using RAYFOLIO on this browser (throttled). */
export function markActive(now = Date.now()) {
  if (NATIVE || !browser()) return;
  const last = Number(localStorage.getItem(ACTIVE_KEY) || 0);
  if (now - last >= MARK_EVERY_MS) localStorage.setItem(ACTIVE_KEY, String(now));
}

/**
 * Signs this browser out if it has been idle for 30 days: removes the login before the
 * Supabase client can read it, and leaves a note for the log-in page. Returns whether it did.
 */
export function expireIfIdle(authKey: string, now = Date.now()) {
  if (!idleExpired(now)) return false;
  const had = !!readDevice(authKey);
  removeDevice(authKey);
  localStorage.removeItem(ACTIVE_KEY);
  if (had) sessionStorage.setItem(IDLE_NOTE_KEY, "1");
  return had;
}

/** Leaves the note for the log-in page after signing out an idle tab. */
export function noteIdleSignOut() {
  if (!browser()) return;
  localStorage.removeItem(ACTIVE_KEY);
  sessionStorage.setItem(IDLE_NOTE_KEY, "1");
}

/** The log-in page asks once whether to explain the sign-out. */
export function takeIdleNote() {
  if (!browser()) return false;
  const had = sessionStorage.getItem(IDLE_NOTE_KEY) === "1";
  sessionStorage.removeItem(IDLE_NOTE_KEY);
  return had;
}
