"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo, cn } from "@/components/ui";

const LINKS = [
  ["How it works", "#how"],
  ["Discipline Score", "#score"],
  ["Pricing", "#pricing"],
  ["FAQ", "#faq"],
];

export function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header className={cn("pt-safe sticky top-0 z-50 bg-mint transition-shadow", scrolled && "shadow-[0_1px_0_rgba(7,43,36,0.12)]")}>
      <nav className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-5 sm:px-8">
        <Logo />
        <ul className="hidden items-center gap-1 lg:flex">
          {LINKS.map(([l, h]) => (
            <li key={h}>
              <a href={h} className="rounded-full px-3.5 py-2 text-[15px] font-semibold text-ink-800 transition hover:bg-ink-800/[0.08]">
                {l}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-1.5">
          <Link href="/signin" className="hidden rounded-full px-4 py-2 text-[15px] font-semibold text-ink-800 hover:bg-ink-800/[0.08] sm:block">
            Log in
          </Link>
          <Link href="/signup" className="inline-flex h-10 items-center rounded-full bg-ink-800 px-5 text-[15px] font-semibold text-white transition hover:bg-ink-700">
            Get started
          </Link>
          <button className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-ink-800 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </nav>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-[calc(4rem+var(--sat))] z-50 flex flex-col bg-mint px-5 pb-8 lg:hidden">
          <div className="flex-1 divide-y divide-ink-800/10 border-t border-ink-800/10">
            {LINKS.map(([l, h]) => (
              <a key={h} href={h} onClick={() => setOpen(false)} className="display block py-5 text-[2.6rem] text-ink-800">
                {l}
              </a>
            ))}
          </div>
          <div className="grid gap-3">
            <Link href="/signup" className="grid h-14 place-items-center rounded-full bg-ink-800 text-base font-semibold text-white">
              Get started, it&apos;s free
            </Link>
            <Link href="/signin" className="grid h-14 place-items-center rounded-full border-2 border-ink-800 text-base font-semibold text-ink-800">
              Log in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
