"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState } from "react";
import { DetectionSetup } from "@/components/app/Detection";
import { PageHead } from "@/components/app/Shell";
import { Button, Card, Field, cn, inputCls } from "@/components/ui";
import { money } from "@/lib/currency";
import { PLANS } from "@/lib/plans";
import { useStore } from "@/lib/store";

export default function Settings() {
  const { state, account: acc, actions } = useStore();
  const router = useRouter();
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

      <Card className="mt-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-sm font-medium text-fg-3">Subscription</div>
            <div className="mt-1 heading text-2xl">You&apos;re on {state.plan}</div>
          </div>
          <div className="text-sm text-fg-3">Active allocation: {money(acc.wallets.reduce((a, w) => a + w.planned, 0), acc.currency)}</div>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p) => {
            const on = state.plan === p.tier;
            return (
              <div key={p.tier} className={cn("flex flex-col rounded-[22px] border-2 p-5", on ? "border-ink-800 bg-mint" : "border-transparent bg-white ring-1 ring-ink-800/[0.06]")}>
                <div className="heading text-2xl">{p.tier}</div>
                <div className={cn("text-sm", on ? "text-ink-800/75" : "text-fg-2")}>{p.title}</div>
                <div className="mt-3 heading text-3xl">{p.price}<span className={cn("text-sm font-medium", on ? "text-ink-800/70" : "text-fg-3")}> {p.per}</span></div>
                <div className={cn("text-xs", on ? "text-ink-800/70" : "text-fg-3")}>Up to {p.cap}</div>
                <ul className={cn("mt-4 flex-1 space-y-1.5 text-sm", on ? "text-ink-800/85" : "text-fg-2")}>
                  {p.perks.slice(0, 3).map((k) => <li key={k} className="flex gap-2"><Check size={14} strokeWidth={3} className="mt-0.5 shrink-0" />{k}</li>)}
                </ul>
                <Button size="sm" className="mt-4" variant={on ? "white" : "dark"} disabled={on} onClick={() => actions.setPlan(p.tier)}>{on ? "Current plan" : `Switch to ${p.tier}`}</Button>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-fg-3">Billing isn&apos;t connected in this build. Switching plans only changes your allocation cap locally.</p>
      </Card>

      <Card className="mt-4">
        <div className="text-sm font-semibold text-red-700">Danger zone</div>
        <p className="mt-2 text-sm text-fg-2">All RAYFOLIO data is stored on this device. Resetting removes every account, wallet and transaction on this device.</p>
        <div className="mt-4 grid gap-2 sm:flex">
          <Button variant="outline" onClick={() => { actions.signOut(); router.push("/signin"); }}>Sign out</Button>
          <Button variant="danger" onClick={() => { if (confirm("Erase all RAYFOLIO data on this device?")) { actions.resetAll(); router.push("/"); } }}>Reset all data</Button>
        </div>
      </Card>
    </div>
  );
}
