"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { HOME } from "@/lib/native/platform";

/** Goes back to wherever the user came from (sign-up, settings, the landing page…). */
export function BackButton() {
  const router = useRouter();
  return (
    <button
      onClick={() => (window.history.length > 1 ? router.back() : router.push(HOME))}
      className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-fg-2 hover:bg-ink-800/5"
    >
      <ArrowLeft size={16} /> Back
    </button>
  );
}
