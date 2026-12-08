"use client";

import { ArrowRight, IdCard } from "lucide-react";
import Link from "next/link";
import { useMembership } from "@/lib/membership";

/** The dashboard's way to the membership card (or to getting one). */
export function MembershipStrip() {
  const { membership: m } = useMembership();
  if (m === undefined) return null;
  return (
    <Link href="/app/membership" className="flex items-center gap-3 rounded-3xl border border-ink-800/10 bg-white px-4 py-3 transition hover:border-ink-800/30">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-800 text-mint">
        <IdCard size={18} />
      </span>
      <span className="min-w-0 flex-1">
        {m ? (
          <>
            <span className="block font-mono text-sm font-semibold tracking-[0.08em]">{m.memberId}</span>
            <span className="block truncate text-xs text-fg-2">{m.tier} · {m.title}</span>
          </>
        ) : (
          <>
            <span className="block text-sm font-semibold">Get your RAYFOLIO Membership ID</span>
            <span className="block text-xs text-fg-2">Your card, with a QR code that never shows your money</span>
          </>
        )}
      </span>
      <span className="flex items-center gap-1 text-sm font-semibold text-ink-800">
        {m ? "View card" : "Get it"} <ArrowRight size={15} />
      </span>
    </Link>
  );
}
