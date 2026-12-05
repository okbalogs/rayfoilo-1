import { Capacitor } from "@capacitor/core";
import { api } from "./api";
import type { PlanTier } from "./plans";

/**
 * Sends the user to Paystack's checkout for a monthly plan.
 * On the web, Paystack returns them to /billing on this site. In the Android app,
 * checkout opens in the phone's browser and returns to the website's /billing page;
 * the app picks up the new plan when it comes back to the foreground.
 */
export async function startCheckout(tier: PlanTier) {
  const callbackUrl = Capacitor.isNativePlatform() ? undefined : `${window.location.origin}/billing`;
  const { authorizationUrl } = await api.checkout(tier, callbackUrl);
  window.location.href = authorizationUrl;
}

export const PLAN_STATUS: Record<string, string> = {
  free: "Free forever",
  active: "Renews monthly",
  "non-renewing": "Cancelled, active until the end of the period",
  attention: "Payment failed: update your card",
  cancelled: "Cancelled",
};
