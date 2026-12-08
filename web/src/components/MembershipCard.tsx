"use client";

import { Crown, Infinity as InfinityIcon, ShieldCheck, Sparkles, Star, type LucideIcon } from "lucide-react";
import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { Membership } from "@/lib/api";
import { PLANS, type PlanTier } from "@/lib/plans";
import { siteUrl } from "@/lib/supabase";
import { cn } from "./ui";

/** The page the card's QR code opens: proves the membership, shows nothing financial. */
export const verifyUrl = (memberId: string) => `${siteUrl()}/verify?id=${encodeURIComponent(memberId)}`;

/** Each plan's card: a colour of its own on the site's dark ink, with a matching glow. */
const FINISH: Record<PlanTier, { bg: string; accent: string; glow: string; icon: LucideIcon; kind: string; line: string }> = {
  Junior: {
    bg: "linear-gradient(160deg,#041814 0%,#073a2b 45%,#0b6a49 100%)",
    accent: "#00E599",
    glow: "rgba(0,229,153,0.45)",
    icon: Sparkles,
    kind: "Financial Member",
    line: "Build the habit. Give every naira a job.",
  },
  Senior: {
    bg: "linear-gradient(160deg,#04101f 0%,#0b2d5c 45%,#1a5cc4 100%)",
    accent: "#6CB6FF",
    glow: "rgba(108,182,255,0.45)",
    icon: Star,
    kind: "Financial Member",
    line: "Master your money.",
  },
  Manager: {
    bg: "linear-gradient(160deg,#0d0620 0%,#2f1460 45%,#6532c2 100%)",
    accent: "#C9A2FF",
    glow: "rgba(201,162,255,0.45)",
    icon: ShieldCheck,
    kind: "Financial Member",
    line: "Manage your entire financial life.",
  },
  Partner: {
    bg: "linear-gradient(160deg,#140e02 0%,#4a3507 45%,#a47a12 100%)",
    accent: "#FFD23F",
    glow: "rgba(255,210,63,0.5)",
    icon: Crown,
    kind: "Premium Member",
    line: "Build financial freedom together.",
  },
};

export function MembershipCard({ m, className }: { m: Pick<Membership, "memberId" | "name" | "tier" | "title" | "memberSince">; className?: string }) {
  const f = FINISH[m.tier];
  const Icon = f.icon;
  const cap = PLANS.find((p) => p.tier === m.tier)?.cap ?? "";
  const unlimited = m.tier === "Partner";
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
      className={cn("relative w-full max-w-[340px] overflow-hidden rounded-[26px] p-[1.5px]", className)}
      style={{ background: `linear-gradient(160deg, ${f.accent}, ${f.accent}33 40%, ${f.accent}99)`, boxShadow: `0 0 0 1px ${f.accent}22, 0 18px 50px -12px ${f.glow}, 0 0 36px -8px ${f.glow}` }}
      role="img"
      aria-label={`RAYFOLIO membership card for ${m.name}, ${m.tier}, ${m.title}, ID ${m.memberId}`}
    >
      <div className="relative flex aspect-[0.64] flex-col overflow-hidden rounded-[25px] px-5 pb-5 pt-5 text-white sm:px-6" style={{ background: f.bg }}>
        {/* light and soft waves */}
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-30 blur-3xl" style={{ background: f.accent }} aria-hidden />
        <svg className="pointer-events-none absolute inset-x-0 top-[18%] h-[38%] w-full opacity-[0.18]" viewBox="0 0 300 160" preserveAspectRatio="none" aria-hidden>
          {[0, 14, 28, 42].map((d) => (
            <path key={d} d={`M-10 ${120 - d} C 70 ${40 - d}, 150 ${150 - d}, 310 ${30 - d}`} fill="none" stroke={f.accent} strokeWidth="1.2" />
          ))}
        </svg>

        {/* top */}
        <div className="relative flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <Image src="/brand/rayfolio-mark.png" alt="" width={30} height={30} className="rounded-[8px]" />
            <div className="leading-tight">
              <div className="heading text-[1rem] tracking-[-0.01em]">RAYFOLIO</div>
              <div className="text-[11px] text-white/65">{f.kind}</div>
            </div>
          </div>
          <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: `${f.accent}26`, boxShadow: `inset 0 0 0 1.5px ${f.accent}`, color: f.accent }} aria-hidden>
            <Icon size={17} strokeWidth={2.4} />
          </span>
        </div>

        {/* middle */}
        <div className="relative mt-auto text-center">
          <div className="heading truncate text-[1.45rem] leading-tight">{m.name}</div>
          <div className="mt-1 text-sm font-semibold" style={{ color: f.accent }}>
            {m.title}
          </div>
          <div className="mx-auto my-3 h-px w-3/4" style={{ background: `linear-gradient(90deg, transparent, ${f.accent}88, transparent)` }} />
          <p className="mx-auto max-w-[15rem] text-[13.5px] leading-snug text-white/85">{f.line}</p>
          <div className="mx-auto mt-4 inline-flex flex-col items-center rounded-2xl px-4 py-2" style={{ background: `${f.accent}1f`, boxShadow: `inset 0 0 0 1.5px ${f.accent}aa` }}>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold">
              <InfinityIcon size={16} strokeWidth={2.6} style={{ color: f.accent }} /> {unlimited ? "Unlimited everything" : "Unlimited wallets"}
            </span>
            {!unlimited && <span className="heading text-[15px] tabular">Up to {cap}</span>}
          </div>
        </div>

        {/* bottom */}
        <div className="relative mt-auto flex items-end gap-3 pt-5">
          <div className="shrink-0 rounded-xl bg-white p-1.5">
            {qr ? <div className="h-[62px] w-[62px] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="h-[62px] w-[62px]" />}
          </div>
          <div className="min-w-0 flex-1 pb-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">RAYFOLIO ID</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold tracking-[0.06em]">{m.memberId}</div>
            <div className="mt-0.5 text-[11px] text-white/60">Member since {new Date(m.memberSince).toLocaleDateString("en-NG", { month: "short", year: "numeric" })}</div>
          </div>
          <span className="heading shrink-0 pb-0.5 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: f.accent }}>
            {m.tier}
          </span>
        </div>
      </div>
    </div>
  );
}
