"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useStore } from "@/lib/store";

/** The app's "/" : no marketing page, just the splash look while it routes to the right screen. */
export function AppEntry() {
  const { state } = useStore();
  const router = useRouter();
  useEffect(() => {
    if (!state.hydrated) return;
    router.replace(!state.user ? "/signup" : state.accounts.length ? "/app" : "/onboarding");
  }, [state.hydrated, state.user, state.accounts.length, router]);
  return (
    <main className="fixed inset-0 grid place-items-center bg-ink-900" aria-busy="true" aria-label="Opening RAYFOLIO">
      <Image src="/brand/rayfolio-glyph.png" alt="" width={112} height={110} priority />
    </main>
  );
}
