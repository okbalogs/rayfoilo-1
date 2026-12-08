"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CreditCard } from "lucide-react";
import { useEffect, useState } from "react";
import { DetectionSetup } from "@/components/app/Detection";
import { PageHead } from "@/components/app/Shell";
import { Button, Card, Field, cn, inputCls } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { PAYMENTS_SOON, PLAN_STATUS, startCheckout, useBillingReady } from "@/lib/billing";
import { PLANS, type PlanTier } from "@/lib/plans";
import { AllocationMeter, OverLimitBanner } from "@/components/app/AllocationMeter";
import { passwordProblem } from "@/lib/password";
import { useStore } from "@/lib/store";

export default function Settings() {
  const { state, account: acc, actions } = useStore();
  const [name, setName] = useState(acc?.name ?? "");
  if (!acc) return null;

  return (
    <div>
      <PageHead kicker="Account & preferences" title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="text-sm font-medium text-fg-3">Profile</div>
          <div className="mt-4 flex min-w-0 items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-mint heading text-xl text-ink-900">{state.user?.firstName?.[0]}</div>
            <div>
              <div className="heading text-xl">{state.user?.firstName} {state.user?.lastName}</div>
              <div className="truncate text-sm text-fg-3">{state.user?.email}</div>
              {state.user?.phone && <div className="text-sm text-fg-3">{state.user.phone}</div>}
            </div>
          </div>
          <form className="mt-6 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); actions.renameAccount(acc.id, name.trim() || acc.name); }}>
            <div className="flex-1"><Field label="Active account name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field></div>
            <Button type="submit" variant="dark" size="lg">Save</Button>
          </form>
        </Card>

        <Card>
          <div className="text-sm font-medium text-fg-3">Accounts</div>
          <div className="mt-4 space-y-2">
            {state.accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 rounded-2xl bg-subtle px-4 py-3">
                <div>
                  <div className="font-semibold">{a.name} {a.id === acc.id && <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-xs font-semibold">Active</span>}</div>
                  <div className="text-xs font-medium text-fg-3">{a.kind} · {a.currency} · {a.wallets.length} wallets</div>
                </div>
                <div className="flex gap-1">
                  {a.id !== acc.id && <Button size="sm" variant="ghost" onClick={() => actions.switchAccount(a.id)}>Switch</Button>}
                  {state.accounts.length > 1 && <Button size="sm" variant="danger" onClick={() => confirm(`Delete ${a.name} and all its data?`) && actions.removeAccount(a.id)}>Delete</Button>}
                </div>
              </div>
            ))}
          </div>
          <Link href="/new-account" className="mt-4 inline-flex h-10 items-center rounded-full px-1 text-sm font-semibold underline underline-offset-4">Add an account or recalibrate with AI</Link>
        </Card>
      </div>

      <div className="mt-4">
        <DetectionSetup />
      </div>

      <Billing />
      <Security />
    </div>
  );
}

const errText = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

function Billing() {
  const { state, account: acc, actions } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const payOff = useBillingReady() === false;
  if (!acc) return null;
  const b = state.billing;
  const paid = state.plan !== "Junior";
  const until = b?.currentPeriodEnd ? new Date(b.currentPeriodEnd).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" }) : null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setErr("");
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(null);
  };
  const choose = (tier: PlanTier) =>
    run(tier, async () => {
      if (tier === "Junior") {
        if (!confirm(`Stop renewing ${state.plan}? You keep it until ${until ?? "the end of the period"}, then move to Junior. Nothing is deleted; if your wallets hold more than Junior's ₦500,000 limit, funding pauses until they're back under.`)) return;
        actions.setBilling((await api.cancelPlan()).plan);
      } else await startCheckout(tier);
    });

  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-fg-3">Subscription</div>
          <div className="mt-1 heading text-2xl">You&apos;re on {state.plan}</div>
          <div className={cn("mt-0.5 text-sm", b?.status === "attention" ? "font-semibold text-coral" : "text-fg-3")}>
            {PLAN_STATUS[b?.status ?? "free"]}
            {paid && until ? ` · ${b?.renews ? "next payment" : "until"} ${until}` : ""}
          </div>
        </div>
      </div>
      <OverLimitBanner />
      <AllocationMeter className="mt-4" />
      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const on = state.plan === p.tier;
          const soon = payOff && p.tier !== "Junior" && !on;
          const label = on ? "Current plan" : p.tier === "Junior" ? (b?.renews ? "Move to Junior" : "Free plan") : soon ? "Coming soon" : `${paid ? "Switch" : "Upgrade"} to ${p.tier}`;
          const disabled = on || soon || busy !== null || (p.tier === "Junior" && !b?.renews);
          return (
            <div key={p.tier} className={cn("flex flex-col rounded-[22px] border-2 p-5", on ? "border-ink-800 bg-mint" : "border-transparent bg-white ring-1 ring-ink-800/[0.06]")}>
              <div className="heading text-2xl">{p.tier}</div>
              <div className={cn("text-sm", on ? "text-ink-800/75" : "text-fg-2")}>{p.title}</div>
              <div className="mt-3 heading text-3xl">{p.price}<span className={cn("text-sm font-medium", on ? "text-ink-800/70" : "text-fg-3")}> {p.per}</span></div>
              <div className={cn("text-xs", on ? "text-ink-800/70" : "text-fg-3")}>Up to {p.cap}</div>
              <ul className={cn("mt-4 flex-1 space-y-1.5 text-sm", on ? "text-ink-800/85" : "text-fg-2")}>
                {p.perks.slice(0, 3).map((k) => <li key={k} className="flex gap-2"><Check size={14} strokeWidth={3} className="mt-0.5 shrink-0" />{k}</li>)}
              </ul>
              <Button size="sm" className="mt-4" variant={on ? "white" : "dark"} disabled={disabled} onClick={() => choose(p.tier)}>
                {busy === p.tier ? "Opening Paystack…" : label}
              </Button>
            </div>
          );
        })}
      </div>
      {payOff && <p className="mt-4 text-sm text-fg-2">{PAYMENTS_SOON}</p>}
      {err && <p className="mt-4 rounded-xl bg-red-500/8 px-4 py-3 text-sm text-red-600">{err}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {b?.canManage && (
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run("manage", async () => void (window.location.href = (await api.manageBilling()).url))}>
            <CreditCard size={15} /> Update card
          </Button>
        )}
        <p className="text-xs text-fg-3">Payments are processed securely by Paystack. Plans renew monthly until you cancel.</p>
      </div>
    </Card>
  );
}

function Security() {
  const { actions } = useStore();
  const router = useRouter();
  const [pw, setPw] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasPassword, setHasPassword] = useState(true);
  useEffect(() => {
    let live = true;
    void api.hasPassword().then((h) => live && setHasPassword(h));
    return () => {
      live = false;
    };
  }, []);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(pw.next);
    if (problem) return setMsg({ ok: false, text: problem });
    setBusy(true);
    try {
      await api.changePassword(pw);
      setPw({ current: "", next: "" });
      setMsg({ ok: true, text: "Password changed. Other devices have been signed out." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    }
    setBusy(false);
  }

  async function deleteAccount() {
    const warning = "This permanently deletes your RAYFOLIO account, every account and transaction, and cancels any paid plan.";
    const answer = prompt(hasPassword ? `${warning} Enter your password to confirm.` : `${warning} Type DELETE to confirm.`);
    if (!answer) return;
    try {
      await api.deleteAccount(hasPassword ? { password: answer } : { confirm: answer });
      actions.resetAll();
      router.push("/signup");
    } catch (e) {
      alert(errText(e));
    }
  }

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <div className="text-sm font-medium text-fg-3">Password</div>
        {!hasPassword ? (
          <p className="mt-3 text-sm text-fg-2">You sign in with Google, so there&apos;s no RAYFOLIO password to change. Manage your sign-in security in your Google account.</p>
        ) : (
        <form className="mt-4 space-y-4" onSubmit={changePassword}>
          <Field label="Current password"><input className={inputCls} type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New password"><input className={inputCls} type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          {msg && <p className={cn("rounded-xl px-4 py-3 text-sm", msg.ok ? "bg-mint-surface text-ink-800" : "bg-red-500/8 text-red-600")}>{msg.text}</p>}
          <Button type="submit" variant="dark" disabled={busy || !pw.current}>Change password</Button>
        </form>
        )}
      </Card>
      <Card>
        <div className="text-sm font-semibold text-red-700">Account</div>
        <p className="mt-2 text-sm text-fg-2">Your data is backed up to your RAYFOLIO account and synced across your devices. Signing out clears it from this device only.</p>
        <div className="mt-4 grid gap-2 sm:flex">
          <Button variant="outline" onClick={() => { actions.signOut(); router.push("/signin"); }}>Sign out</Button>
          <Button variant="danger" onClick={deleteAccount}>Delete account</Button>
        </div>
        <p className="mt-4 text-xs text-fg-3">
          <Link href="/terms" className="underline underline-offset-2">Terms of Service</Link> · <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>
        </p>
      </Card>
    </div>
  );
}
