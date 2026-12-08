"use client";

import { BadgeCheck, ShieldOff } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MembershipCard } from "@/components/MembershipCard";
import { Logo } from "@/components/ui";
import { api, ApiError, type VerifiedMember } from "@/lib/api";

/*
 * Where a membership card's QR code leads. It confirms that a RAYFOLIO membership is real
 * and shows only what the member allows: no balances, wallets, transactions or contacts.
 */
function Verify() {
  const id = (useSearchParams().get("id") ?? "").trim().toUpperCase();
  const [fetched, setState] = useState<{ m?: VerifiedMember; error?: string }>({});
  const state = id ? fetched : { error: "This link has no membership ID." };

  useEffect(() => {
    if (!id) return;
    api
      .verifyMember(id)
      .then((m) => setState({ m }))
      .catch((e) => setState({ error: e instanceof ApiError && e.status === 404 ? "No public RAYFOLIO membership matches this ID. It may be private or mistyped." : "Couldn't check this membership right now. Try again." }));
  }, [id]);

  return (
    <div className="min-h-dvh bg-paper px-4 py-8 text-fg">
      <div className="mx-auto max-w-md">
        <Logo href="/" />
        <h1 className="heading mt-10 text-3xl">Membership check</h1>
        {!state.m && !state.error && <div className="mt-8 aspect-[1.586] animate-pulse rounded-[22px] bg-subtle" />}
        {state.m && (
          <>
            <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-ink-700">
              <BadgeCheck size={18} className="text-mint" /> Verified RAYFOLIO member
            </div>
            <div className="mt-6">
              <MembershipCard m={state.m} />
            </div>
            <p className="mt-6 text-sm text-fg-2">
              {state.m.name} has been a RAYFOLIO member since {new Date(state.m.memberSince).toLocaleDateString("en-NG", { month: "long", year: "numeric" })} and is on the {state.m.tier} plan. RAYFOLIO never shows a member&apos;s money on this page.
            </p>
          </>
        )}
        {state.error && (
          <div className="mt-8 flex gap-3 rounded-3xl bg-subtle p-5">
            <ShieldOff size={20} className="mt-0.5 shrink-0 text-fg-3" />
            <p className="text-[15px] text-fg-2">{state.error}{id && <span className="mt-2 block font-mono text-sm text-fg-3">{id}</span>}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <Verify />
    </Suspense>
  );
}
