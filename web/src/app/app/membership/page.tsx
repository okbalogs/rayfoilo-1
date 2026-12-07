"use client";

import { Check, Copy, Eye, EyeOff, Share2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { MembershipCard, verifyUrl } from "@/components/MembershipCard";
import { PageHead } from "@/components/app/Shell";
import { Button, Card, cn } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useMembership } from "@/lib/membership";
import { useStore } from "@/lib/store";

export default function MembershipPage() {
  const { actions } = useStore();
  const { membership: m, error, set } = useMembership();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  async function claim() {
    setBusy(true);
    try {
      set(await api.claimMembership());
    } catch (e) {
      actions.notify(e instanceof ApiError ? e.message : "Couldn't reach RAYFOLIO. Try again.", "warn");
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    if (!m) return;
    setBusy(true);
    try {
      set(await api.setMembershipVisibility(!m.publicVerify));
    } catch (e) {
      actions.notify(e instanceof ApiError ? e.message : "Couldn't save that. Try again.", "warn");
    } finally {
      setBusy(false);
    }
  }

  async function copy(what: "id" | "link") {
    if (!m) return;
    await navigator.clipboard?.writeText(what === "id" ? m.memberId : verifyUrl(m.memberId)).catch(() => {});
    setCopied(what);
    setTimeout(() => setCopied(""), 1800);
  }

  async function share() {
    if (!m) return;
    const data = { title: "My RAYFOLIO membership", text: `I'm a RAYFOLIO ${m.tier}, ${m.title}. Give Your Money A Job.`, url: verifyUrl(m.memberId) };
    if (navigator.share) await navigator.share(data).catch(() => {});
    else await copy("link");
  }

  return (
    <div>
      <PageHead kicker="Profile" title="Membership" />
      {m === undefined && !error && <div className="h-60 max-w-[440px] animate-pulse rounded-[22px] bg-subtle" />}
      {error && m === undefined && <Card><p className="text-fg-2">{error}</p></Card>}

      {m === null && (
        <Card className="max-w-2xl">
          <div className="flex gap-3">
            <Sparkles size={20} className="mt-0.5 shrink-0 text-ink-700" />
            <p className="text-[15px] leading-relaxed text-fg-2">
              <span className="font-semibold text-fg">You don&apos;t have a Membership ID yet.</span> It&apos;s your RAYFOLIO identity: a card with your name, plan and title, and a QR code anyone can scan to confirm it. It never shows your money.
            </p>
          </div>
          <Button variant="dark" size="lg" onClick={claim} disabled={busy} className="mt-6 w-full sm:w-auto">
            {busy ? "Generating your ID…" : "Get my Membership ID"}
          </Button>
        </Card>
      )}

      {m && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_1fr]">
          <div>
            <MembershipCard m={m} />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={share}><Share2 size={16} /> Share</Button>
              <Button variant="outline" onClick={() => copy("id")}>{copied === "id" ? <Check size={16} /> : <Copy size={16} />} {copied === "id" ? "Copied" : "Copy ID"}</Button>
              <Button variant="outline" onClick={() => copy("link")}>{copied === "link" ? <Check size={16} /> : <Copy size={16} />} {copied === "link" ? "Copied" : "Copy verify link"}</Button>
            </div>
          </div>

          <div className="grid content-start gap-4">
            <Card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold">Public verification</h2>
                  <p className="mt-1 text-sm text-fg-2">
                    {m.publicVerify
                      ? "Scanning your QR code shows your first name, last initial, plan, title and member-since date. Never balances, wallets, transactions, email or phone."
                      : "Your QR code shows nothing. Turn this on to let people confirm your membership."}
                  </p>
                </div>
                <button
                  role="switch"
                  aria-checked={m.publicVerify}
                  aria-label="Public verification"
                  onClick={toggle}
                  disabled={busy}
                  className={cn("relative h-7 w-12 shrink-0 rounded-full transition", m.publicVerify ? "bg-ink-800" : "bg-ink-800/15")}
                >
                  <span className={cn("absolute top-1 grid h-5 w-5 place-items-center rounded-full bg-white transition-all", m.publicVerify ? "left-6" : "left-1")}>
                    {m.publicVerify ? <Eye size={11} /> : <EyeOff size={11} />}
                  </span>
                </button>
              </div>
            </Card>

            <Card>
              <h2 className="font-semibold">Your title follows your plan</h2>
              <p className="mt-1 text-sm text-fg-2">
                You&apos;re on <span className="font-semibold text-fg">{m.tier}</span>, {m.title}. Your ID stays the same when you upgrade or downgrade; the card updates automatically.{" "}
                <Link href="/app/settings" className="font-semibold text-ink-800 underline underline-offset-2">See plans</Link>
              </p>
              <ol className="mt-4 space-y-2 border-l-2 border-ink-800/10 pl-4">
                {m.history.map((h, i) => (
                  <li key={`${h.at}-${i}`} className="text-sm">
                    <span className="font-semibold">{h.tier}</span> <span className="text-fg-2">· {h.title}</span>
                    <span className="block text-xs text-fg-3">{i === m.history.length - 1 ? "Joined" : "Changed"} {new Date(h.at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
