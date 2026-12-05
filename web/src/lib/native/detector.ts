import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { RawAlert } from "../detect";

/*
 * Bridge to the Android TransactionDetector plugin
 * (android/app/src/main/java/com/rayfolio/app/detect). Android only: iOS does
 * not let apps read other apps' notifications or SMS, and the web has no access.
 */

interface TransactionDetectorPlugin {
  isEnabled(): Promise<{ enabled: boolean }>;
  openSettings(): Promise<void>;
  getPending(): Promise<{ items: RawAlert[] }>;
  remove(opts: { ids: string[] }): Promise<void>;
  clear(): Promise<void>;
  setMuted(opts: { packages: string[] }): Promise<void>;
  addListener(event: "alert", fn: (a: RawAlert) => void): Promise<PluginListenerHandle>;
}

const Detector = registerPlugin<TransactionDetectorPlugin>("TransactionDetector");

export const detectionSupported = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export async function detectionEnabled() {
  if (!detectionSupported()) return false;
  try {
    return (await Detector.isEnabled()).enabled;
  } catch {
    return false;
  }
}

export const openDetectionSettings = () => (detectionSupported() ? Detector.openSettings() : Promise.resolve());

/** Read everything queued on the device and clear it from the native queue. */
export async function drainAlerts(): Promise<RawAlert[]> {
  if (!detectionSupported()) return [];
  const { items } = await Detector.getPending();
  if (items.length) await Detector.remove({ ids: items.map((i) => i.id) });
  return items;
}

export const onAlert = (fn: (a: RawAlert) => void) => Detector.addListener("alert", fn);

export const setMutedSources = (packages: string[]) => (detectionSupported() ? Detector.setMuted({ packages }) : Promise.resolve());
