import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import { Logo } from "@/components/ui";

/** Set these where the site is built (Vercel / the APK workflow). */
export const LEGAL = {
  /** The person or registered business that runs RAYFOLIO. */
  operator: process.env.NEXT_PUBLIC_LEGAL_NAME || "RAYFOLIO",
  /** Where users write about their account, privacy requests and complaints. */
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  updated: "6 December 2026",
};

export function Contact() {
  return LEGAL.email ? (
    <a href={`mailto:${LEGAL.email}`} className="font-semibold text-fg underline underline-offset-2">
      {LEGAL.email}
    </a>
  ) : (
    // Set NEXT_PUBLIC_CONTACT_EMAIL so users have an address to write to (the NDPA expects one).
    <span className="font-semibold text-fg">the RAYFOLIO team</span>
  );
}

export function LegalPage({ title, intro, children }: { title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="pt-safe sticky top-0 z-10 border-b border-ink-800/10 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5 sm:px-8">
          <Logo />
          <BackButton />
        </div>
      </header>
      <main className="pb-safe mx-auto max-w-3xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <h1 className="heading text-[2.6rem] leading-none sm:text-6xl">{title}</h1>
        <p className="mt-3 text-sm text-fg-3">Last updated {LEGAL.updated}</p>
        <div className="mt-6 text-[17px] leading-relaxed text-fg-2">{intro}</div>
        <div className="legal mt-10 space-y-10">{children}</div>
        <p className="mt-14 border-t border-ink-800/10 pt-6 text-sm text-fg-3">
          See also: <Link href="/terms" className="underline underline-offset-2">Terms of Service</Link> · <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>
        </p>
      </main>
    </div>
  );
}

export function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={`s${n}`} className="scroll-mt-24">
      <h2 className="heading text-2xl sm:text-3xl">
        <span className="mr-2 text-fg-3">{n}.</span>
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-[16px] leading-relaxed text-fg-2 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-fg [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">{children}</div>
    </section>
  );
}
