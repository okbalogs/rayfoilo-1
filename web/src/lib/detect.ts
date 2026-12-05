/*
 * Turns a bank / fintech notification (or an SMS alert shown by the Messages
 * app) into a suggested transaction. The Android listener does a cheap native
 * pre-filter; this is the real parser, kept in TypeScript so it is testable.
 *
 * Nothing here is final: every detected item is a suggestion the user confirms
 * into a wallet (spending) or the Main Wallet (money in), or dismisses.
 */

export type RawAlert = {
  /** Stable id from the native side. */
  id: string;
  /** Android package that posted the notification. */
  pkg: string;
  /** Human app name if the native side could resolve it. */
  app?: string;
  title?: string;
  text: string;
  /** epoch ms, used only for ordering and de-duplication. */
  postedAt?: number;
};

export type Detected = {
  id: string;
  direction: "debit" | "credit";
  amount: number;
  /** Who was paid / who paid, or the bank's narration. */
  counterparty?: string;
  balance?: number;
  source: string;
  /** Android package, used to mute a noisy source. */
  pkg: string;
  raw: string;
  postedAt?: number;
};

const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;
const CUR = String.raw`(?:NGN|₦|N(?=\s?\d))`;

const DEBIT = /\b(debit(?:ed)?|dr|sent|paid|payment|purchase|withdrawal|withdrawn|transfer(?:red)? to|spent|charged|pos|atm|airtime|bill)\b/i;
const CREDIT = /\b(credit(?:ed)?|cr|received|deposit(?:ed)?|transfer from|incoming|refund(?:ed)?|reversal|salary)\b/i;
/** Messages that mention money but are not completed transactions. */
const NOISE = /\b(otp|one[- ]time|token|code is|verification|failed|declined|unsuccessful|insufficient|loan offer|you (?:can|could|may) (?:get|borrow)|win|promo|cashback offer|requested|request from|pending)\b/i;

const toNum = (s: string) => Number(s.replace(/,/g, ""));

export function parseAlert(a: RawAlert): Detected | null {
  const raw = [a.title, a.text].filter(Boolean).join(" · ").replace(/\s+/g, " ").trim();
  if (!raw || NOISE.test(raw)) return null;

  // Strip the balance first so it is never mistaken for the amount.
  let balance: number | undefined;
  const balRe = new RegExp(String.raw`(?:avail(?:able)?\.?\s*)?bal(?:ance)?\.?\s*[:=]?\s*${CUR}?\s?${NUM}`, "i");
  const bm = raw.match(balRe);
  if (bm) balance = toNum(bm[1]);
  const body = bm ? raw.replace(bm[0], " ") : raw;

  // Amount: labelled ("Amt: 5,000.00") wins, then the first currency-prefixed figure.
  const labelled = body.match(new RegExp(String.raw`\b(?:amt|amount)\s*[:=]?\s*${CUR}?\s?${NUM}`, "i"));
  const prefixed = body.match(new RegExp(String.raw`${CUR}\s?${NUM}`, "i"));
  const m = labelled ?? prefixed;
  if (!m) return null;
  const amount = toNum(m[1]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e11) return null;

  // Direction: explicit CR/DR next to the amount beats keywords elsewhere.
  const after = body.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 6);
  const before = body.slice(Math.max(0, (m.index ?? 0) - 12), m.index);
  let direction: Detected["direction"] | null = /^\s*(cr)\b/i.test(after) || /\bcr\b/i.test(before) ? "credit" : /^\s*(dr)\b/i.test(after) || /\bdr\b/i.test(before) ? "debit" : null;
  if (!direction) {
    const d = body.search(DEBIT);
    const c = body.search(CREDIT);
    if (d < 0 && c < 0) return null;
    direction = c >= 0 && (d < 0 || c < d) ? "credit" : "debit";
  }

  return {
    id: a.id,
    direction,
    amount,
    counterparty: counterpartyOf(body, direction),
    balance,
    source: a.app || appName(a.pkg),
    pkg: a.pkg,
    raw: raw.slice(0, 300),
    postedAt: a.postedAt,
  };
}

function counterpartyOf(body: string, dir: Detected["direction"]): string | undefined {
  const pats =
    dir === "debit"
      ? [/\b(?:desc|narration|naration|details?)\s*[:=]\s*([^·\n]+?)(?=\s+(?:date|dt|time|ref|avail|bal|acct?)\b|[·\n]|$)/i, /\bto\s+([A-Z][\w&'.\- ]{1,40}?)(?=[.,·\n]| on | via | ref|$)/i, /\bat\s+([A-Z][\w&'.\- ]{1,40}?)(?=[.,·\n]| on |$)/i]
      : [/\bfrom\s+([A-Z][\w&'.\- ]{1,40}?)(?=[.,·\n]| on | via | ref|$)/i, /\b(?:desc|narration|naration|details?)\s*[:=]\s*([^·\n]+?)(?=\s+(?:date|dt|time|ref|avail|bal|acct?)\b|[·\n]|$)/i];
  for (const p of pats) {
    const m = body.match(p);
    if (m) {
      const v = m[1].replace(/\s+/g, " ").trim().replace(/[.,;:]$/, "");
      if (v && !/^\d+$/.test(v)) return titleCase(v).slice(0, 40);
    }
  }
  return undefined;
}

const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s);

const KNOWN: Record<string, string> = {
  "team.opay.pay": "OPay",
  "com.transsnet.palmpay": "PalmPay",
  "com.kudabank.app": "Kuda",
  "com.gtbank.gtworldv1": "GTBank",
  "com.firstbank.firstmobile": "FirstBank",
  "com.google.android.apps.messaging": "SMS",
  "com.samsung.android.messaging": "SMS",
  "com.android.mms": "SMS",
};

export function appName(pkg: string) {
  return KNOWN[pkg] ?? pkg.split(".").filter((p) => !["com", "ng", "app", "android", "mobile"].includes(p)).pop() ?? pkg;
}

/** A label for the ledger entry the user confirms. */
export function labelFor(d: Detected) {
  if (d.counterparty) return d.direction === "debit" ? d.counterparty : `From ${d.counterparty}`;
  return d.direction === "debit" ? `${d.source} payment` : `${d.source} deposit`;
}
