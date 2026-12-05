"use client";

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { closeTopLayer } from "@/lib/native/back";
import { useStore } from "@/lib/store";

/** Screens where back leaves the app instead of going back. */
const ROOTS = ["/", "/app", "/signup", "/signin", "/onboarding"];
const norm = (p: string) => (p.length > 1 ? p.replace(/\/$/, "") : p);

/**
 * Native-only behaviour, mounted once in the root layout: hides the splash once
 * the first real screen has rendered, and wires the Android back button.
 * Does nothing in a browser.
 */
export function NativeShell() {
  const { state } = useStore();
  const path = norm(usePathname() || "/");
  const router = useRouter();
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  });

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    document.documentElement.classList.add("native");
    // Never leave the user stuck on the splash, whatever happens.
    const t = setTimeout(() => SplashScreen.hide().catch(() => {}), 4000);
    const sub = App.addListener("backButton", ({ canGoBack }) => {
      if (closeTopLayer()) return;
      if (ROOTS.includes(pathRef.current) || !canGoBack) App.exitApp();
      else router.back();
    });
    return () => {
      clearTimeout(t);
      sub.then((h) => h.remove()).catch(() => {});
    };
  }, [router]);

  // "/" in the app is only a redirect; hide the splash on the screen it lands on.
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !state.hydrated || path === "/") return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {})));
    return () => cancelAnimationFrame(id);
  }, [state.hydrated, path]);

  return null;
}
