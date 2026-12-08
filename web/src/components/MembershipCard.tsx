"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { Membership } from "@/lib/api";
import type { PlanTier } from "@/lib/plans";
import { siteUrl } from "@/lib/supabase";
import { cn } from "./ui";

/** The page the card's QR code opens: proves the membership, shows nothing financial. */
export const verifyUrl = (memberId: string) => `${siteUrl()}/verify?id=${encodeURIComponent(memberId)}`;

/** Each plan's card finish. */
const FINISH: Record<PlanTier, { bg: string; accent: string; label: string }> = {
  Junior: { bg: "linear-gradient(135deg,#041814 0%,#0e3b32 60%,#175145 100%)", accent: "#00E599", label: "Junior" },
  Senior: { bg: "linear-gradient(135deg,#1d1606 0%,#4a3a0c 55%,#8a6d1c 100%)", accent: "#FFD23F", label: "Senior" },
  Manager: { bg: "linear-gradient(135deg,#06141d 0%,#0d3346 55%,#1f6278 100%)", accent: "#7CD9DB", label: "Manager" },
  Partner: { bg: "linear-gradient(135deg,#120a1c 0%,#2d1846 55%,#5b2f7a 100%)", accent: "#E9C8FF", label: "Partner" },
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "RF";

export function MembershipCard({ m, className }: { m: Pick<Membership, "memberId" | "name" | "tier" | "title" | "memberSince">; className?: string }) {
  const f = FINISH[m.tier];
  const [qr, setQr] = useState("");

  useEffect(() => {
    let live = true;
    void QRCode.toString(verifyUrl(m.memberId), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#041814", light: "#ffffff" } }).then((svg) => live && setQr(svg));
    return () => {
      live = false;
    };
  }, [m.memberId]);

  return (
    <div
      className={cn("relative aspect-[1.586] w-full max-w-[440px] overflow-hidden rounded-[22px] p-5 text-white shadow-[0_24px_60px_-20px_rgba(4,24,20,0.55)] sm:p-6", className)}
      style={{ background: f.bg }}
      role="img"
      aria-label={`RAYFOLIO membership card for ${m.name}, ${m.tier}, ${m.title}, ID ${m.memberId}`}
    >
      {/* soft light */}
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-25 blur-2xl" style={{ background: f.accent }} aria-hidden />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Image src="/brand/rayfolio-mark.png" alt="" width={28} height={28} className="rounded-[7px]" />
            <span className="heading text-[1.05rem] tracking-[-0.01em]">RAYFOLIO</span>
          </div>
          <span className="rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ background: f.accent, color: "#041814" }}>
            {f.label}
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold" style={{ background: "rgba(255,255,255,0.14)", boxShadow: `0 0 0 2px ${f.accent}` }} aria-hidden>
                {initials(m.name)}
              </span>
              <div className="min-w-0">
                <div className="truncate text-lg font-semibold leading-tight">{m.name}</div>
                <div className="text-sm font-medium" style={{ color: f.accent }}>
                  {m.title}
                </div>
              </div>
            </div>
            <div className="mt-4 font-mono text-[15px] font-semibold tracking-[0.12em] sm:text-base">{m.memberId}</div>
            <div className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-white/55">Member since {new Date(m.memberSince).toLocaleDateString("en-NG", { month: "short", year: "numeric" })}</div>
          </div>
          <div className="shrink-0 rounded-xl bg-white p-1.5">
            {qr ? <div className="h-[68px] w-[68px] sm:h-20 sm:w-20 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="h-[68px] w-[68px] sm:h-20 sm:w-20" />}
          </div>
        </div>
      </div>
    </div>
  );
}
