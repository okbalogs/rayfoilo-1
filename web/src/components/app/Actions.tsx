"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Button, Field, ICONS, IconTile, Modal, chipCls, cn, inputCls } from "@/components/ui";
import { CURRENCIES, money } from "@/lib/currency";
import { roomIn } from "@/lib/limits";
import { useStore } from "@/lib/store";
import type { Frequency } from "@/lib/types";

type Kind =
  | { k: "deposit"; amount?: number; label?: string; detectedId?: string }
  | { k: "spend"; walletId?: string; amount?: number; label?: string; detectedId?: string }
  | { k: "move"; fromId?: string }
  | { k: "fund"; walletId?: string }
  | { k: "goal" }
  | { k: "contribute"; goalId: string }
  | { k: "wallet" }
  | { k: "overspend"; walletId: string; amount: number };

const Ctx = createContext<(k: Kind) => void>(() => {});
export const useActions = () => useContext(Ctx);

export function ActionsProvider({ children }: { children: ReactNode }) {
  const [m, setM] = useState<Kind | null>(null);
  const close = () => setM(null);
  return (
    <Ctx.Provider value={setM}>
      {children}
      {m?.k === "deposit" && <Deposit onClose={close} amount={m.amount} label={m.label} detectedId={m.detectedId} />}
      {m?.k === "spend" && <Spend onClose={close} walletId={m.walletId} amount={m.amount} label={m.label} detectedId={m.detectedId} onOver={(walletId, amount) => setM({ k: "overspend", walletId, amount })} />}
      {m?.k === "move" && <Move onClose={close} fromId={m.fromId} />}
      {m?.k === "fund" && <Fund onClose={close} walletId={m.walletId} />}
      {m?.k === "goal" && <NewGoal onClose={close} />}
      {m?.k === "contribute" && <Contribute onClose={close} goalId={m.goalId} />}
      {m?.k === "wallet" && <NewWallet onClose={close} />}
      {m?.k === "overspend" && <Overspend onClose={close} walletId={m.walletId} amount={m.amount} />}
    </Ctx.Provider>
  );
}

/* ---------- helpers ---------- */

function useAcc() {
  const { account, actions } = useStore();
  return { acc: account!, actions, sym: CURRENCIES[account?.currency ?? "NGN"].symbol, fmt: (n: number) => money(n, account?.currency ?? "NGN") };
}

function Amount({ value, onChange, sym, max }: { value: number; onChange: (n: number) => void; sym: string; max?: number }) {
  return (
    <div>
      <div className="flex items-baseline gap-2 border-b-2 border-ink-800/10 pb-2 focus-within:border-ink-800">
        <span className="heading text-3xl text-fg-3">{sym}</span>
        <input
          autoFocus
          inputMode="decimal"
          value={value ? value.toLocaleString() : ""}
          onChange={(e) => onChange(Number(e.target.value.replace(/[^\d.]/g, "")) || 0)}
          placeholder="0"
          className="heading w-full min-w-0 bg-transparent text-5xl tabular outline-none placeholder:text-fg-3/30"
          aria-label="Amount"
        />
      </div>
      {max !== undefined && (
        <div className="mt-3 flex gap-2">
          {[0.25, 0.5, 1].map((p) => (
            <button type="button" key={p} onClick={() => onChange(Math.floor(max * p))} className="h-9 rounded-full bg-ink-800/[0.06] px-4 text-sm font-semibold text-fg-2 hover:bg-ink-800/10">
              {p === 1 ? "Max" : `${p * 100}%`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function WalletPick({ value, onChange, exclude, showBalance = true }: { value: string; onChange: (id: string) => void; exclude?: string; showBalance?: boolean }) {
  const { acc, fmt } = useAcc();
  return (
    <div className="grid grid-cols-1 gap-2 sm:max-h-56 sm:grid-cols-2 sm:overflow-y-auto">
      {acc.wallets
        .filter((w) => w.id !== exclude)
        .map((w) => (
          <button
            type="button"
            key={w.id}
            onClick={() => onChange(w.id)}
            className={cn("flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition", value === w.id ? "border-ink-800 bg-mint-surface" : "border-ink-800/10 bg-white hover:border-ink-800/30")}
          >
            <IconTile icon={w.icon} color={w.color} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{w.name}</span>
              {showBalance && <span className={cn("block text-xs tabular", w.balance < 0 ? "text-red-700" : "text-fg-3")}>{fmt(w.balance)}</span>}
            </span>
          </button>
        ))}
    </div>
  );
}

/* ---------- modals ---------- */

type Prefill = { amount?: number; label?: string; detectedId?: string };

function Deposit({ onClose, amount, label: initialLabel, detectedId }: { onClose: () => void } & Prefill) {
  const { acc, actions, sym, fmt } = useAcc();
  const [amt, setAmt] = useState(amount ?? 0);
  const [label, setLabel] = useState(initialLabel ?? "");
  const [autoJob, setAutoJob] = useState(true);
  return (
    <Modal open onClose={onClose} title="Add money" kicker="Record an inflow">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (amt <= 0) return;
          actions.deposit(amt, label || "Deposit to Main Wallet");
          if (detectedId) actions.dropDetected(detectedId);
          if (autoJob) setTimeout(() => actions.fundAll(), 0);
          onClose();
        }}
      >
        <Amount value={amt} onChange={setAmt} sym={sym} />
        <Field group label="Source">
          <div className="flex flex-wrap gap-2">
            {["Salary", "Side hustle", "Allowance", "Business income", "Gift"].map((s) => (
              <button type="button" key={s} onClick={() => setLabel(s)} className={chipCls(label === s)}>
                {s}
              </button>
            ))}
          </div>
        </Field>
        <label className="flex items-start gap-3 rounded-2xl bg-mint-surface p-4">
          <input type="checkbox" checked={autoJob} onChange={(e) => setAutoJob(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#072B24]" />
          <span>
            <span className="block text-sm font-semibold">Give this money a job right away</span>
            <span className="block text-xs text-fg-2">Auto-fund wallets toward their plan. Main Wallet after deposit: {fmt(acc.main + amt)}</span>
          </span>
        </label>
        <Button type="submit" size="lg" className="w-full" disabled={amt <= 0}>
          Deposit {amt > 0 && fmt(amt)}
        </Button>
      </form>
    </Modal>
  );
}

function Spend({ onClose, walletId, onOver, amount, label: initialLabel, detectedId }: { onClose: () => void; walletId?: string; onOver: (id: string, amt: number) => void } & Prefill) {
  const { acc, actions, sym, fmt } = useAcc();
  const [wid, setWid] = useState(walletId ?? acc.wallets[0]?.id ?? "");
  const [sub, setSub] = useState("");
  const [amt, setAmt] = useState(amount ?? 0);
  const [label, setLabel] = useState(initialLabel ?? "");
  const w = acc.wallets.find((x) => x.id === wid);
  return (
    <Modal open onClose={onClose} title="Record spending" kicker="Deduct">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!w || amt <= 0) return;
          const over = actions.spend(w.id, amt, label, sub || undefined);
          if (detectedId) actions.dropDetected(detectedId);
          if (over > 0) onOver(w.id, over);
          else onClose();
        }}
      >
        <Amount value={amt} onChange={setAmt} sym={sym} />
        <Field group label="From wallet">
          <WalletPick value={wid} onChange={(id) => { setWid(id); setSub(""); }} />
        </Field>
        {w && w.subwallets.length > 0 && (
          <Field group label="Sub-wallet (optional)">
            <div className="flex flex-wrap gap-2">
              {w.subwallets.map((s) => (
                <button type="button" key={s.id} onClick={() => setSub(sub === s.id ? "" : s.id)} className={chipCls(sub === s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          </Field>
        )}
        <Field label="What was it for?">
          <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Weekly groceries" />
        </Field>
        {w && amt > Math.max(0, w.balance) && <p className="rounded-xl bg-sun/40 px-4 py-3 text-sm font-medium text-ink-800">This is {fmt(amt - Math.max(0, w.balance))} more than {w.name} holds. You&apos;ll choose how to handle it next.</p>}
        <Button type="submit" size="lg" variant="dark" className="w-full" disabled={!w || amt <= 0}>
          Record {amt > 0 && fmt(amt)}
        </Button>
      </form>
    </Modal>
  );
}

function Overspend({ onClose, walletId, amount }: { onClose: () => void; walletId: string; amount: number }) {
  const { acc, actions, fmt } = useAcc();
  const w = acc.wallets.find((x) => x.id === walletId);
  const [from, setFrom] = useState("");
  const donors = acc.wallets.filter((x) => x.id !== walletId && x.balance > 0);
  if (!w) return null;
  return (
    <Modal open onClose={() => { actions.resolveOverspend(walletId, amount, "keep"); onClose(); }} title={`${w.name} is ${fmt(amount)} over plan`} kicker="Was this unexpected?">
      <p className="-mt-2 mb-6 text-fg-2">RAYFOLIO does not judge. Life happens. How would you like to handle this?</p>
      <div className="space-y-3">
        <div className="rounded-2xl bg-mint-surface p-4">
          <div className="flex items-center gap-3">
            <span className="text-xl">⇄</span>
            <div className="flex-1">
              <div className="font-semibold">Reallocate (conscious trade-off)</div>
              <div className="text-xs text-fg-2">Move {fmt(amount)} from another wallet. Earns the most discipline.</div>
            </div>
          </div>
          {donors.length ? (
            <>
              <div className="mt-3 flex flex-wrap gap-2">
                {donors.map((d) => (
                  <button key={d.id} onClick={() => setFrom(d.id)} className={chipCls(from === d.id)}>
                    {d.name} · {fmt(d.balance)}
                  </button>
                ))}
              </div>
              <Button size="sm" className="mt-3" disabled={!from} onClick={() => { actions.resolveOverspend(walletId, amount, "reallocate", from); onClose(); }}>
                Make the trade-off
              </Button>
            </>
          ) : (
            <p className="mt-2 text-xs text-fg-3">No funded wallets to move from yet.</p>
          )}
        </div>
        <button onClick={() => { actions.resolveOverspend(walletId, amount, "exception"); onClose(); }} className="flex w-full items-center gap-3 rounded-2xl border border-ink-800/10 bg-white p-4 text-left hover:border-ink-800/20">
          <IconTile icon="shield" color="#FFD23F" size={40} />
          <div>
            <div className="font-semibold">Emergency / exception</div>
            <div className="text-xs text-fg-2">Record as a one-off unforeseen expense.</div>
          </div>
        </button>
        <button onClick={() => { actions.resolveOverspend(walletId, amount, "adjust"); onClose(); }} className="flex w-full items-center gap-3 rounded-2xl border border-ink-800/10 bg-white p-4 text-left hover:border-ink-800/20">
          <IconTile icon="target" color="#7CD9DB" size={40} />
          <div>
            <div className="font-semibold">Adjust plan</div>
            <div className="text-xs text-fg-2">Increase {w.name}&apos;s planned allocation by {fmt(amount)}.</div>
          </div>
        </button>
        <button onClick={() => { actions.resolveOverspend(walletId, amount, "keep"); onClose(); }} className="w-full py-2 text-sm text-fg-3 hover:text-fg">
          Keep as overspend & close
        </button>
      </div>
    </Modal>
  );
}

function Move({ onClose, fromId }: { onClose: () => void; fromId?: string }) {
  const { acc, actions, sym, fmt } = useAcc();
  const [from, setFrom] = useState(fromId ?? acc.wallets.find((w) => w.balance > 0)?.id ?? "");
  const [to, setTo] = useState("");
  const [amt, setAmt] = useState(0);
  const f = acc.wallets.find((w) => w.id === from);
  return (
    <Modal open onClose={onClose} title="Move money" kicker="Intentional reallocation">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          actions.move(from, to, amt);
          onClose();
        }}
      >
        <Amount value={amt} onChange={setAmt} sym={sym} max={Math.max(0, f?.balance ?? 0)} />
        <Field group label="From (gives up money)">
          <WalletPick value={from} onChange={setFrom} />
        </Field>
        <Field group label="To (receives money)">
          <WalletPick value={to} onChange={setTo} exclude={from} />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={!f || !to || amt <= 0 || amt > f.balance}>
          Move {amt > 0 && fmt(amt)}
        </Button>
      </form>
    </Modal>
  );
}

function Fund({ onClose, walletId }: { onClose: () => void; walletId?: string }) {
  const { acc, actions, sym, fmt } = useAcc();
  const { state } = useStore();
  const room = roomIn(acc, state.accounts, state.plan);
  const [wid, setWid] = useState(walletId ?? acc.wallets.find((w) => w.balance < w.planned)?.id ?? acc.wallets[0]?.id ?? "");
  const w = acc.wallets.find((x) => x.id === wid);
  const need = w ? Math.max(0, w.planned - w.balance) : 0;
  const [amt, setAmt] = useState(Math.min(need, acc.main));
  return (
    <Modal open onClose={onClose} title="Fund a wallet" kicker={`Main Wallet · ${fmt(acc.main)} available`}>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          actions.fund(wid, amt);
          onClose();
        }}
      >
        <Amount value={amt} onChange={setAmt} sym={sym} max={acc.main} />
        <Field group label="Wallet" hint={w ? `${fmt(need)} needed to reach plan` : undefined}>
          <WalletPick value={wid} onChange={(id) => { setWid(id); const x = acc.wallets.find((y) => y.id === id); if (x) setAmt(Math.min(Math.max(0, x.planned - x.balance), acc.main)); }} />
        </Field>
        {acc.main <= 0 && <p className="rounded-xl bg-sun/40 px-4 py-3 text-sm font-medium text-ink-800">Your Main Wallet is empty. Add money first.</p>}
        {amt > room && (
          <p className="rounded-xl bg-sun/40 px-4 py-3 text-sm font-medium text-ink-800">
            {room > 0 ? `Only ${fmt(room)} more fits in your wallets on the ${state.plan} plan.` : `Your wallets are at the ${state.plan} plan's limit.`} Spend, move money back to the Main Wallet, archive a wallet or upgrade.
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={!w || amt <= 0 || amt > acc.main || amt > room}>
          Fund {amt > 0 && fmt(amt)}
        </Button>
      </form>
    </Modal>
  );
}

const GOAL_ICONS = ["shield", "home", "car", "grad", "plane", "gem", "laptop", "leaf"];

function NewGoal({ onClose }: { onClose: () => void }) {
  const { actions, sym } = useAcc();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(GOAL_ICONS[0]);
  const [target, setTarget] = useState(0);
  const [freq, setFreq] = useState<Frequency>("Monthly");
  return (
    <Modal open onClose={onClose} title="Set a goal" kicker="Targeted milestone">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          actions.addGoal({ name: name || "Emergency fund", icon, target, frequency: freq });
          onClose();
        }}
      >
        <Field group label="Goal">
          <div className="mb-3 flex flex-wrap gap-2">
            {GOAL_ICONS.map((i) => (
              <button type="button" key={i} onClick={() => setIcon(i)} aria-label={i} aria-pressed={icon === i} className={cn("grid h-12 w-12 place-items-center rounded-xl border-2 transition", icon === i ? "border-ink-800 bg-mint" : "border-ink-800/10 bg-white")}>
                <Glyph icon={i} />
              </button>
            ))}
          </div>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Emergency fund" aria-label="Goal name" />
        </Field>
        <Field group label="Target">
          <Amount value={target} onChange={setTarget} sym={sym} />
        </Field>
        <Field group label="Contribution frequency" hint="No dates. Just a rhythm.">
          <div className="grid grid-cols-2 gap-2">
            {(["Weekly", "Bi-Weekly", "Monthly", "Milestone Pace"] as Frequency[]).map((f) => (
              <button type="button" key={f} onClick={() => setFreq(f)} className={cn("h-12 rounded-xl border-2 text-sm font-semibold transition", freq === f ? "border-ink-800 bg-ink-800 text-white" : "border-ink-800/10 bg-white")}>
                {f}
              </button>
            ))}
          </div>
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={target <= 0}>
          Create goal
        </Button>
      </form>
    </Modal>
  );
}

function Contribute({ onClose, goalId }: { onClose: () => void; goalId: string }) {
  const { acc, actions, sym, fmt } = useAcc();
  const g = acc.goals.find((x) => x.id === goalId);
  const [from, setFrom] = useState<string>("main");
  const [amt, setAmt] = useState(0);
  if (!g) return null;
  const available = from === "main" ? acc.main : (acc.wallets.find((w) => w.id === from)?.balance ?? 0);
  return (
    <Modal open onClose={onClose} title={`Save toward ${g.name}`} kicker={`${fmt(g.saved)} of ${fmt(g.target)}`}>
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          actions.contribute(goalId, amt, from === "main" ? undefined : from);
          onClose();
        }}
      >
        <Amount value={amt} onChange={setAmt} sym={sym} max={Math.max(0, Math.min(available, g.target - g.saved))} />
        <Field group label="From">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setFrom("main")} className={chipCls(from === "main")}>
              Main Wallet · {fmt(acc.main)}
            </button>
            {acc.wallets.filter((w) => w.balance > 0).map((w) => (
              <button type="button" key={w.id} onClick={() => setFrom(w.id)} className={chipCls(from === w.id)}>
                {w.name} · {fmt(w.balance)}
              </button>
            ))}
          </div>
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={amt <= 0 || amt > available}>
          Save {amt > 0 && fmt(amt)}
        </Button>
      </form>
    </Modal>
  );
}

const WALLET_ICONS = ["wallet", "home", "food", "bus", "book", "piggy", "sparkles", "shield", "pill", "gift"];
const WALLET_COLORS = ["#00E599", "#7CD9DB", "#C4F27A", "#FFD23F", "#FFAB8A", "#9AD4FF"];

function NewWallet({ onClose }: { onClose: () => void }) {
  const { actions, sym } = useAcc();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(WALLET_ICONS[0]);
  const [color, setColor] = useState(WALLET_COLORS[0]);
  const [planned, setPlanned] = useState(0);
  return (
    <Modal open onClose={onClose} title="New primary wallet" kicker="Give money a new job">
      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          actions.addWallet({ name: name || "New wallet", icon, color, planned });
          onClose();
        }}
      >
        <Field label="Name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Family support" autoFocus />
        </Field>
        <Field group label="Icon & colour">
          <div className="flex flex-wrap gap-2">
            {WALLET_ICONS.map((i) => (
              <button type="button" key={i} onClick={() => setIcon(i)} aria-label={i} aria-pressed={icon === i} className={cn("grid h-12 w-12 place-items-center rounded-xl border-2 transition", icon === i ? "border-ink-800 bg-mint" : "border-ink-800/10 bg-white")}>
                <Glyph icon={i} />
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            {WALLET_COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} className={cn("h-8 w-8 rounded-full ring-offset-2 ring-offset-paper", color === c && "ring-2 ring-ink-800")} style={{ background: c }} aria-label={c} />
            ))}
          </div>
        </Field>
        <Field group label="Planned amount">
          <Amount value={planned} onChange={setPlanned} sym={sym} />
        </Field>
        <Button type="submit" size="lg" className="w-full">
          Create wallet
        </Button>
      </form>
    </Modal>
  );
}

function Glyph({ icon }: { icon: string }) {
  const I = ICONS[icon as keyof typeof ICONS];
  return I ? <I size={20} strokeWidth={2.2} /> : <span>{icon}</span>;
}
