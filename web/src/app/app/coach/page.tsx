"use client";

import Image from "next/image";
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useRef, useState } from "react";
import { PageHead } from "@/components/app/Shell";
import { Card, cn } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { coachReply, coachSnapshot } from "@/lib/coach";
import { useStore } from "@/lib/store";

type Msg = { id: number; who: "ai" | "me"; text: string };

const PROMPTS = ["How do I raise my score?", "What should I fund next?", "Where did my money go?", "I overspent, help", "How are my goals?"];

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
  const { state, account } = useStore();
  const first = state.user?.firstName || "there";
  const [msgs, setMsgs] = useState<Msg[]>(() => [{ id: 0, who: "ai", text: coachReply("hello", account, first) }]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, typing]);

  function send(text: string) {
    const t = text.trim();
    if (!t || typing) return;
    setMsgs((m) => [...m, { id: m.length, who: "me", text: t }]);
    setInput("");
    setTyping(true);
    const history = msgs.slice(1).map(({ who, text }) => ({ who, text }));
    const answer = account
      ? api
          .aiCoach({ message: t, history, snapshot: coachSnapshot(account) })
          .then((r) => r.reply)
          .catch((e) =>
            // Over the daily limit: say so. Anything else: the built-in coach answers offline.
            e instanceof ApiError && e.code === "ai_limit" ? e.message : coachReply(t, account, first),
          )
      : Promise.resolve(coachReply(t, account, first));
    void answer.then((text) => {
      setMsgs((m) => [...m, { id: m.length, who: "ai", text }]);
      setTyping(false);
    });
  }

  return (
    <div>
      <PageHead kicker="RF AI · powered by Grok" title="AI Coach" />
      <Card className="flex h-[calc(100dvh-230px)] min-h-[480px] flex-col p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <AnimatePresence initial={false}>
            {msgs.map((m) => (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-3", m.who === "me" && "justify-end")}>
                {m.who === "ai" && <Image src="/brand/rayfolio-mark.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-[9px]" />}
                <div className={cn("max-w-[78%] rounded-3xl px-5 py-3 text-[15px] leading-relaxed", m.who === "ai" ? "rounded-tl-md bg-subtle" : "rounded-tr-md bg-ink-800 text-white")}>
                  <Rich text={m.text} />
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
