import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";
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

/*
 * Whether the server can take payments (its Paystack key is set). Until then paid plans show
 * "Coming soon"; they switch on by themselves once the key is added and the backend redeployed.
 * Unknown (still loading, or offline) counts as available, so nothing flickers.
 */
let ready: boolean | undefined;
let asking: Promise<boolean> | null = null;
const askServer = () =>
  (asking ??= api
    .health()
    .then((h) => (ready = h.billing === true))
    .catch(() => {
      asking = null;
      return true;
    }));

export function useBillingReady(): boolean | undefined {
  const [value, setValue] = useState(ready);
  useEffect(() => {
    if (ready !== undefined) return;
    let live = true;
    void askServer().then((v) => live && setValue(v));
    return () => {
      live = false;
    };
  }, []);
  return value;
}

/** Shown wherever a paid plan would be bought while payments aren't switched on. */
export const PAYMENTS_SOON = "Paid plans are coming soon. Junior is free and has everything you need to start.";
