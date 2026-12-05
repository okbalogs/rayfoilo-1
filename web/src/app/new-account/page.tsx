import type { Metadata } from "next";
import { Onboarding } from "@/components/Onboarding";

export const metadata: Metadata = { title: "New account" };

export default function Page() {
  return <Onboarding addAccount />;
}
