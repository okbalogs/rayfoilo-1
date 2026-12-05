"use client";

import Image from "next/image";
import Link from "next/link";
import { animate, motion, useInView } from "motion/react";
import {
  BookOpen,
  Bus,
  Car,
  Gem,
  Gift,
  GraduationCap,
  HeartHandshake,
  Home,
  Landmark,
  Laptop,
  Leaf,
  Megaphone,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Shield,
  ShoppingCart,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
  Wifi,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBackLayer } from "@/lib/native/back";
import { HOME } from "@/lib/native/platform";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------- Brand ---------- */

export function Logo({ href = HOME, size = 32, tone = "ink" }: { href?: string; size?: number; tone?: "ink" | "white" }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2" aria-label="RAYFOLIO home">
      <Image src="/brand/rayfolio-mark.png" alt="" width={size} height={size} priority className="rounded-[8px]" />
      <span className={cn("heading text-[1.15rem] tracking-[-0.01em]", tone === "white" ? "text-white" : "text-ink-800")}>RAYFOLIO</span>
    </Link>
  );
}

/* ---------- Icons for wallets & goals ---------- */

export const ICONS: Record<string, LucideIcon> = {
  home: Home,
  food: UtensilsCrossed,
  bus: Bus,
  book: BookOpen,
  data: Wifi,
  piggy: PiggyBank,
  sparkles: Sparkles,
  shield: Shield,
  laptop: Laptop,
  chart: TrendingUp,
  receipt: Receipt,
  megaphone: Megaphone,
  users: Users,
  car: Car,
  leaf: Leaf,
  wallet: Wallet,
  bank: Landmark,
  cart: ShoppingCart,
  heart: HeartHandshake,
  gift: Gift,
  pill: Pill,
  target: Target,
  plane: Plane,
  grad: GraduationCap,
  gem: Gem,
};

/** Coloured tile with an icon. Accepts an icon key; falls back to rendering the raw text (older data used emoji). */
export function IconTile({ icon, color = "#00E599", size = 44, className }: { icon: string; color?: string; size?: number; className?: string }) {
  const Icon = ICONS[icon];
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-[14px] text-ink-800", className)} style={{ width: size, height: size, background: color }}>
      {Icon ? <Icon size={Math.round(size * 0.45)} strokeWidth={2.2} /> : <span style={{ fontSize: size * 0.45 }}>{icon}</span>}
    </span>
  );
}

/* ---------- Motion ---------- */

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function Counter({ to, format = (n) => Math.round(n).toLocaleString(), duration = 1.2, className }: { to: number; format?: (n: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, to, { duration, ease: [0.2, 0.7, 0.2, 1], onUpdate: setV });
    return () => c.stop();
  }, [inView, to, duration]);
  return (
    <span ref={ref} className={cn("tabular", className)}>
      {format(v)}
    </span>
  );
}

/* ---------- Data viz ---------- */

export function ScoreRing({ value, size = 180, stroke = 14, onDark = false, label = true }: { value: number; size?: number; stroke?: number; onDark?: boolean; label?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke={onDark ? "rgba(255,255,255,0.12)" : "#E0ECE6"} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#00E599"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(100, value)) / 100) }}
          transition={{ duration: 1.2, ease: [0.2, 0.7, 0.2, 1] }}
        />
      </svg>
      {label && (
        <div className="absolute inset-0 grid place-items-center text-center" role="img" aria-label={`Score ${Math.round(value)} out of 100`}>
          <div>
            <div className={cn("heading leading-none tabular", onDark ? "text-white" : "text-ink-800")} style={{ fontSize: size * 0.32 }}>
              {Math.round(value)}
            </div>
            <div className={cn("mt-1 text-xs font-medium", onDark ? "text-fg-dim" : "text-fg-3")}>out of 100</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Bar({ value, max, color = "#00E599", className }: { value: number; max: number; color?: string; className?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const over = value < 0;
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-ink-800/[0.07]", className)}>
      <motion.div className="h-full rounded-full" style={{ background: over ? "#E5484D" : color }} initial={{ width: 0 }} animate={{ width: over ? "100%" : `${pct}%` }} transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }} />
    </div>
  );
}

/* ---------- Form & surfaces ---------- */

export function Button({
  children,
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "dark" | "ghost" | "outline" | "danger" | "white"; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      {...props}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold transition-[background,transform,border-color] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
        size === "sm" && "h-9 px-4 text-[13px]",
        size === "md" && "h-11 px-5 text-sm",
        size === "lg" && "h-[52px] px-7 text-[15px]",
        variant === "primary" && "bg-mint text-ink-900 hover:bg-mint-light",
        variant === "dark" && "bg-ink-800 text-white hover:bg-ink-700",
        variant === "white" && "bg-white text-ink-800 hover:bg-mint-muted",
        variant === "ghost" && "text-fg-2 hover:bg-ink-800/5 hover:text-fg",
        variant === "outline" && "border-2 border-ink-800/12 bg-white text-fg hover:border-ink-800/40",
        variant === "danger" && "bg-red-500/10 text-red-700 hover:bg-red-500/15",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Labelled form field. Use `group` when the children are a set of buttons rather than one input. */
export function Field({ label, hint, children, group }: { label: string; hint?: string; children: ReactNode; group?: boolean }) {
  const inner = (
    <>
      <span className="mb-2 block text-sm font-semibold text-fg">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-fg-3">{hint}</span>}
    </>
  );
  return group ? (
    <div role="group" aria-label={label} className="block">
      {inner}
    </div>
  ) : (
    <label className="block">{inner}</label>
  );
}

export const inputCls =
  "h-12 w-full rounded-xl border-2 border-ink-800/10 bg-white px-4 text-[15px] text-fg outline-none transition placeholder:text-fg-3/70 focus:border-ink-800";

export const chipCls = (on: boolean) =>
  cn("rounded-full border-2 px-3.5 py-1.5 text-sm font-medium transition", on ? "border-ink-800 bg-ink-800 text-white" : "border-ink-800/10 bg-white text-fg hover:border-ink-800/30");

export function Card({ children, className, tone = "white" }: { children: ReactNode; className?: string; tone?: "white" | "ink" | "mint" }) {
  return (
    <div
      className={cn(
        "relative min-w-0 rounded-[24px] p-5 sm:p-6",
        tone === "white" && "bg-white shadow-[0_1px_0_rgba(7,43,36,0.06)] ring-1 ring-ink-800/[0.06]",
        tone === "ink" && "bg-ink-800 text-white",
        tone === "mint" && "bg-mint text-ink-900",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Modal({ open, onClose, title, kicker, children }: { open: boolean; onClose: () => void; title: string; kicker?: string; children: ReactNode }) {
  useBackLayer(open, onClose);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <motion.div className="absolute inset-0 bg-ink-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 38 }}
        className="pb-safe relative max-h-[calc(100dvh-var(--sat)-1.5rem)] w-full overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[28px] bg-paper shadow-2xl sm:max-w-lg sm:rounded-[28px]"
      >
        <div className="sticky top-0 z-10 bg-paper px-5 pb-4 pt-3 sm:px-8 sm:pt-7">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink-800/15 sm:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div>
              {kicker && <div className="mb-1 text-sm font-medium text-fg-3">{kicker}</div>}
              <h2 className="heading text-[1.6rem] leading-tight">{title}</h2>
            </div>
            <button onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-800/[0.06] text-fg transition hover:bg-ink-800/10" aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="px-5 pb-6 sm:px-8 sm:pb-8">{children}</div>
      </motion.div>
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-[20px] bg-subtle px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-mint text-ink-900">{icon}</div>
      <div className="heading text-lg">{title}</div>
      <p className="mt-1 max-w-sm text-sm text-fg-2">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
