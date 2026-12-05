import type { Metadata } from "next";
import { Onboarding } from "@/components/Onboarding";

export const metadata: Metadata = { title: "Build your plan" };

export default function Page() {
  return <Onboarding />;
}
