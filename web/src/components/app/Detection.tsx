"use client";

import { App } from "@capacitor/app";
import { ArrowDownLeft, ArrowUpRight, BellRing, Check, ShieldCheck, Smartphone, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useActions } from "@/components/app/Actions";
import { Button, Card, cn } from "@/components/ui";
import { money } from "@/lib/currency";
import { labelFor, parseAlert, type Detected, type RawAlert } from "@/lib/detect";
import { detectionEnabled, detectionSupported, drainAlerts, onAlert, openDetectionSettings, setMutedSources } from "@/lib/native/detector";
import { useStore } from "@/lib/store";

/** Mounted once in the app shell: pulls queued bank alerts from Android and keeps them flowing in. */
export function useDetectionSync() {
  const { state, actions } = useStore();
  const ready = state.hydrated && !!state.user;
  const { addDetected } = actions;

  const ingest = useCallback(
    (raw: RawAlert[]) => addDetected(raw.map(parseAlert).filter((d): d is Detected => d !== null)),
    [addDetected],
  );

  useEffect(() => {
    if (!ready || !detectionSupported()) return;
    const pull = () => drainAlerts().then(ingest).catch(() => {});
    pull();
    const subs = [
      // Live alert while the app is open: import it and clear it from the native queue.
      onAlert(() => pull()),
      App.addListener("resume", pull),
    ];
    return () => {
      subs.forEach((p) => p.then((h) => h.remove()).catch(() => {}));
    };
  }, [ready, ingest]);

  const muted = state.mutedSources.join("|");
  useEffect(() => {
    if (ready) setMutedSources(muted ? muted.split("|") : []).catch(() => {});
  }, [ready, muted]);
}

/** Pending detections, each confirmed into a wallet / the Main Wallet or dismissed. */
export function DetectedInbox({ limit = 5 }: { limit?: number }) {
  const { state, account, actions } = useStore();
  const open = useActions();
  if (!account || !state.detected.length) return null;
  const list = state.detected.slice(0, limit);

  return (
    <Card className="ring-2 ring-mint">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="heading flex items-center gap-2 text-xl">
            <BellRing size={19} /> Detected from your bank alerts
          </h2>
          <p className="mt-0.5 text-sm text-fg-3">Confirm each one so your wallets match real life. Nothing is recorded until you do.</p>
        </div>
        <span className="heading grid h-8 min-w-8 shrink-0 place-items-center rounded-full bg-mint px-2 text-sm tabular">{state.detected.length}</span>
      </div>
      <ul className="mt-3 divide-y divide-divider">
        {list.map((d) => {
          const debit = d.direction === "debit";
          return (
            <li key={d.id} className="py-3">
              <div className="flex items-center gap-3">
                <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-900", debit ? "bg-[#FFAB8A]" : "bg-mint")}>
                  {debit ? <ArrowUpRight size={18} strokeWidth={2.2} /> : <ArrowDownLeft size={18} strokeWidth={2.2} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{labelFor(d)}</div>
                  <div className="truncate text-[13px] text-fg-3">
                    {debit ? "Money out" : "Money in"} · {d.source}
                  </div>
                </div>
                <span className="heading shrink-0 text-[16px] tabular">
                  {debit ? "−" : "+"}
                  {money(d.amount, account.currency)}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-2">{d.raw}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="dark"
                  onClick={() => open(debit ? { k: "spend", amount: d.amount, label: labelFor(d), detectedId: d.id } : { k: "deposit", amount: d.amount, label: labelFor(d), detectedId: d.id })}
                >
                  <Check size={14} /> {debit ? "Pick a wallet" : "Add to Main Wallet"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => actions.dropDetected(d.id)}>
                  <X size={14} /> Not mine / ignore
                </Button>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => confirm(`Stop reading alerts from ${d.source}?`) && actions.muteSource(d.pkg)} aria-label={`Mute ${d.source}`}>
                  <VolumeX size={14} />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {state.detected.length > limit && <p className="pt-2 text-sm text-fg-3">+{state.detected.length - limit} more in Activity</p>}
    </Card>
  );
}

/** Status + turn-on flow. `compact` is the Home nudge; the full version lives in Settings. */
export function DetectionSetup({ compact = false }: { compact?: boolean }) {
  const { state, actions } = useStore();
  const supported = detectionSupported();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    if (!supported) return;
    let live = true;
    const check = () => detectionEnabled().then((v) => live && setEnabled(v));
    check();
    const sub = App.addListener("resume", check);
    return () => {
      live = false;
      sub.then((h) => h.remove()).catch(() => {});
    };
  }, [supported]);

  if (compact) {
    if (!supported || enabled !== false) return null;
    return (
      <Card tone="ink" className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-mint text-ink-900">
          <BellRing size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="heading text-lg">Catch spending automatically</div>
          <p className="text-sm text-white/70">Let RAYFOLIO read transaction alerts from your bank apps and SMS, so you never forget to log a spend.</p>
        </div>
        <Button onClick={() => openDetectionSettings()} className="w-full sm:w-auto">
          Turn on
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="heading flex items-center gap-2 text-xl">
        <BellRing size={19} /> Transaction detection
      </h2>
      {!supported ? (
        <div className="mt-3 flex gap-3 rounded-2xl bg-subtle p-4">
          <Smartphone size={20} className="mt-0.5 shrink-0" />
          <p className="text-sm text-fg-2">
            Available in the RAYFOLIO Android app. It reads debit and credit alerts from your bank and fintech apps (and bank SMS) and suggests them here for you to confirm. iPhones and browsers don&apos;t allow apps to read other apps&apos; alerts.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-subtle p-4">
            <div>
              <div className="font-semibold">{enabled ? "On" : "Off"}</div>
              <div className="text-sm text-fg-3">{enabled ? "Reading bank and fintech transaction alerts" : "Needs notification access"}</div>
            </div>
            <Button variant={enabled ? "outline" : "dark"} onClick={() => openDetectionSettings()}>
              {enabled ? "Manage" : "Turn on"}
            </Button>
          </div>
          {state.mutedSources.length > 0 && (
            <div className="mt-4">
              <div className="text-sm font-semibold">Muted sources</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {state.mutedSources.map((p) => (
                  <button key={p} onClick={() => actions.unmuteSource(p)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink-800/[0.06] px-3 text-sm font-medium hover:bg-ink-800/10">
                    {p} <X size={13} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <ul className="mt-4 space-y-2 text-sm text-fg-2">
        {[
          "Only alerts with an amount and a word like debit, credit, sent or received are kept. Everything else is ignored on your phone.",
          "Chats (WhatsApp, Telegram, email and others) are never read.",
          "Alerts stay on your device. Nothing is recorded until you confirm it.",
        ].map((t) => (
          <li key={t} className="flex gap-2">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-mint-deep" />
            {t}
          </li>
        ))}
      </ul>
    </Card>
  );
}
