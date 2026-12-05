"use client";

import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { api, ApiError, hasSession } from "@/lib/api";
import { useStore } from "@/lib/store";

/** Paystack sends customers here after checkout (?reference=…). */
export default function BillingReturn() {
  return (
    <AuthShell>
      <Suspense fallback={<Status kind="wait" title="Confirming your payment…" />}>
        <Confirm />
      </Suspense>
    </AuthShell>
  );
}

function Confirm() {
  const params = useSearchParams();
  const reference = params.get("reference") || params.get("trxref") || "";
  const { actions } = useStore();
  const [result, setResult] = useState<{ ok: boolean; title: string; body: string } | null>(null);

  useEffect(() => {
    if (!reference) return;
    let live = true;
    api
      .verifyPayment(reference)
      .then(async (r) => {
        if (!live) return;
        if (r.status === "success") {
          if (hasSession()) await api.me().then((m) => actions.setBilling(m.plan)).catch(() => {});
          setResult({ ok: true, title: `You're on ${r.tier}`, body: "Payment received. Your plan renews monthly; cancel any time in Settings." });
        } else setResult({ ok: false, title: "Payment not completed", body: r.status === "abandoned" ? "Checkout was closed before paying. Nothing was charged." : "Paystack didn't confirm this payment. Nothing changed on your plan." });
      })
      .catch((e) => live && setResult({ ok: false, title: "We couldn't confirm this payment", body: e instanceof ApiError ? e.message : "Try again in a moment." }));
    return () => {
      live = false;
    };
  }, [reference, actions]);

  if (!reference) return <Status kind="error" title="No payment to confirm" body="This page is where Paystack sends you after checkout." />;
  if (!result) return <Status kind="wait" title="Confirming your payment…" />;
  return <Status kind={result.ok ? "ok" : "error"} title={result.title} body={result.body} signedIn={!!hasSession()} />;
}

function Status({ kind, title, body, signedIn }: { kind: "wait" | "ok" | "error"; title: string; body?: string; signedIn?: boolean }) {
  const Icon = kind === "wait" ? Loader2 : kind === "ok" ? CheckCircle2 : XCircle;
  return (
    <div>
      <Icon size={44} className={kind === "wait" ? "animate-spin text-fg-3" : kind === "ok" ? "text-mint-deep" : "text-coral"} />
      <h2 className="heading mt-5 text-[2.2rem] leading-none sm:text-5xl">{title}</h2>
      {body && <p className="mt-3 text-fg-2">{body}</p>}
      {kind !== "wait" && (
        <div className="mt-8 space-y-3">
          {signedIn ? (
            <Link href="/app/settings" className="inline-flex h-12 items-center rounded-full bg-ink-800 px-6 font-semibold text-white">
              Back to RAYFOLIO
            </Link>
          ) : (
            <p className="rounded-2xl bg-mint-surface p-4 text-sm text-ink-800">Using the RAYFOLIO app? Go back to it now. Your plan updates there automatically.</p>
          )}
        </div>
      )}
    </div>
  );
}
