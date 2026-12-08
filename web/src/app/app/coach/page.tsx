"use client";

import Image from "next/image";
import { ArrowUp, Check, Sparkles, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useRef, useState } from "react";
import { PageHead } from "@/components/app/Shell";
import { Card, cn } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { coachReply, coachSnapshot } from "@/lib/coach";
import { check } from "@/lib/coachActions";
import { useStore } from "@/lib/store";
import type { CoachMsg, CoachSuggestion } from "@/lib/types";


const PROMPTS = ["How do I raise my score?", "What should I fund next?", "Set up a wallet for my rent", "Where did my money go?", "I overspent, help", "How are my goals?"];

/** Renders **bold** segments without injecting HTML. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
        p.startsWith("**") ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>,
      )}
    </>
  );
}

export default function Coach() {
  const { state, account, actions: store } = useStore();
  const first = state.user?.firstName || "there";
  // The chat is saved with the account: it survives reloads and syncs with the account.
  const saved = account?.coach ?? [];
  const greeting: CoachMsg = { id: "hello", who: "ai", text: coachReply("hello", account, first), at: 0 };
  const msgs = [greeting, ...saved];
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, typing]);

  function send(text: string) {
    const t = text.trim();
    if (!t || typing || !account) return;
    const accountId = account.id;
    // Tell the coach which of its suggestions were applied or dismissed.
    const history = saved.slice(-20).map(({ who, text, actions }) => {
      const notes = (actions ?? []).filter((x) => x.status !== "pending").map((x) => `${x.status === "applied" ? "Applied" : "Dismissed"}: ${check(x.action, account, state.accounts).label}`);
      return { who, text: (notes.length ? `${text}\n[${notes.join("; ")}]` : text).slice(0, 1500) };
    });
    store.addCoachMsg(accountId, { who: "me", text: t });
    setInput("");
    setTyping(true);
    void api
      .aiCoach({ message: t, history, snapshot: coachSnapshot(account, state.accounts) })
      .then((r) => ({ text: r.reply, actions: (r.actions ?? []).map((action) => ({ action, status: "pending" as const })) }))
      .catch((e) => ({
        // Over the daily limit: say so. Anything else: the built-in coach answers offline.
        text: e instanceof ApiError && e.code === "ai_limit" ? e.message : coachReply(t, account, first),
        actions: [] as CoachSuggestion[],
      }))
      .then(({ text, actions }) => {
        store.addCoachMsg(accountId, { who: "ai", text, actions: actions.length ? actions : undefined });
        setTyping(false);
      });
  }

  function decide(msgId: string, index: number, apply: boolean) {
    const sug = saved.find((m) => m.id === msgId)?.actions?.[index];
    if (!sug || sug.status !== "pending" || !account) return;
    if (apply) {
      const c = check(sug.action, account, state.accounts);
      if (!c.run) return;
      c.run(store);
      store.notify(`${c.label}${c.detail ? ` (${c.detail})` : ""}: done.`, "success");
    }
    store.setCoachSuggestion(account.id, msgId, index, apply ? "applied" : "dismissed");
  }

  function clear() {
    if (account && saved.length && window.confirm("Clear this chat? The coach will start fresh.")) store.clearCoach(account.id);
  }

  return (
    <div>
      <PageHead kicker="RF AI" title="AI Coach">
        {saved.length > 0 && (
          <button onClick={clear} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-ink-800/10 px-4 text-sm font-semibold text-fg-2 transition hover:border-ink-800/40 hover:text-fg">
            <Trash2 size={15} /> Clear chat
          </button>
        )}
      </PageHead>
      <Card className="flex h-[calc(100dvh-230px)] min-h-[480px] flex-col p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <AnimatePresence initial={false}>
            {msgs.map((m) => (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-3", m.who === "me" && "justify-end")}>
                {m.who === "ai" && <Image src="/brand/rayfolio-mark.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-[9px]" />}
                <div className={cn("max-w-[78%]", m.who === "me" && "contents")}>
                  <div className={cn("rounded-3xl px-5 py-3 text-[15px] leading-relaxed", m.who === "ai" ? "rounded-tl-md bg-subtle" : "max-w-[78%] rounded-tr-md bg-ink-800 text-white")}>
                    <Rich text={m.text} />
                  </div>
                  {account && !!m.actions?.length && (
                    <div className="mt-2 space-y-2">
                      {m.actions.some((a) => a.status === "pending") && <p className="px-1 text-xs text-fg-3">Suggested by RF. Nothing changes until you tap Apply.</p>}
                      {m.actions.map((sug, i) => {
                        const c = check(sug.action, account, state.accounts);
                        return (
                          <div key={i} className="rounded-2xl border border-ink-800/10 bg-white p-3.5">
                            <div className="flex items-start gap-3">
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mint-surface text-ink-800">
                                {sug.status === "applied" ? <Check size={15} strokeWidth={3} /> : <Sparkles size={15} />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold">{c.label}</div>
                                {c.detail && <div className="text-sm text-fg-2">{c.detail}</div>}
                                {sug.status === "pending" && c.error && <div className="mt-1 text-xs text-red-600">{c.error}</div>}
                                {sug.status !== "pending" && <div className="mt-1 text-xs font-semibold text-fg-3">{sug.status === "applied" ? "Applied" : "Dismissed"}</div>}
                              </div>
                            </div>
                            {sug.status === "pending" && (
                              <div className="mt-3 flex flex-wrap gap-2 pl-11">
                                <button onClick={() => decide(m.id, i, true)} disabled={!c.run} className="h-9 rounded-full bg-ink-800 px-4 text-sm font-semibold text-white transition disabled:opacity-40">
                                  Apply
                                </button>
                                <button onClick={() => decide(m.id, i, false)} className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-fg-2 hover:bg-ink-800/5">
                                  <X size={14} /> Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {typing && (
            <div className="flex gap-3">
              <Image src="/brand/rayfolio-mark.png" alt="" width={32} height={32} className="h-8 w-8 rounded-[9px]" />
              <div className="flex items-center gap-1 rounded-3xl rounded-tl-md bg-subtle px-5 py-4">
                {[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-fg-3" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />)}
              </div>
            </div>
          )}
          <div ref={end} />
        </div>
        <div className="border-t border-ink-800/10 p-4">
          <div className="scrollbar-none mb-3 flex gap-2 overflow-x-auto">
            {PROMPTS.map((p) => (
              <button key={p} onClick={() => send(p)} className="shrink-0 rounded-full border border-ink-800/10 px-3.5 py-1.5 text-sm text-fg-2 transition hover:border-ink-800/40 hover:text-fg">{p}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-center gap-2 rounded-full border border-ink-800/10 bg-paper py-1.5 pl-5 pr-1.5 focus-within:border-ink-800">
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about your wallets, score or goals…" className="flex-1 bg-transparent text-[15px] outline-none" aria-label="Message" />
            <button type="submit" disabled={!input.trim()} className="grid h-10 w-10 place-items-center rounded-full bg-mint text-ink-900 transition disabled:opacity-40" aria-label="Send"><ArrowUp size={18} /></button>
          </form>
        </div>
      </Card>
    </div>
  );
}
