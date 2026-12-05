"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";

const POINTS = [
  ["Give every naira a job", "Set spending limits before money leaves your account."],
  ["Trade off, don't feel guilty", "Overspend? Choose where it comes from, on purpose."],
  ["A score for habits, not wealth", "Your Discipline Score rewards consistency at any income."],
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-[1fr_1.05fr]">
      <aside className="hidden flex-col justify-between bg-mint p-12 text-ink-800 lg:flex">
        <Logo />
        <div>
          <h1 className="display text-[clamp(3.5rem,6.4vw,6.4rem)]">Give your money a job.</h1>
          <ul className="mt-10 max-w-md space-y-5">
            {POINTS.map(([t, d]) => (
              <li key={t} className="flex gap-4">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink-800 text-mint">
                  <Check size={15} strokeWidth={3} />
                </span>
                <div>
                  <div className="text-lg font-semibold">{t}</div>
                  <div className="mt-0.5 text-ink-800/70">{d}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm font-medium text-ink-800/70">Free to start. No card needed. Built for Nigerian earners.</p>
      </aside>
      <main className="flex flex-col px-5 pb-[max(1.25rem,var(--sab))] pt-[calc(1.25rem+var(--sat))] sm:px-12 sm:py-8">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
