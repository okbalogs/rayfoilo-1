"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, inputCls } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password";
import { useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase";

/** Where the reset email lands: Supabase signs the user in from the link, then they pick a new password. */
export default function ResetPassword() {
  const { actions } = useStore();
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    const linkError = new URLSearchParams(window.location.hash.slice(1)).get("error_description");
    if (linkError) queueMicrotask(() => setReady(false));
    else void supabase.auth.getSession().then(({ data: d }) => setReady((r) => r || !!d.session));
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setErr(problem);
    if (password !== confirm) return setErr("Passwords don't match.");
    setErr("");
    setBusy(true);
    try {
      await api.setNewPassword(password);
      actions.startSession(await api.me());
      router.replace("/app");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-3 self-start rounded-full bg-mint-surface px-3 py-1 text-sm font-semibold text-ink-800">Reset password</div>
      <h2 className="heading text-[2.4rem] leading-none sm:text-5xl">Choose a new password</h2>
      {ready === false ? (
        <>
          <p className="mt-3 text-fg-2">This reset link is invalid or has expired.</p>
          <Link href="/forgot-password" className="mt-8 inline-flex items-center gap-2 font-semibold text-ink-800 underline underline-offset-4">
            Send a new link <ArrowRight size={16} />
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-5">
          <Field label="New password" hint={PASSWORD_HINT}>
            <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password">
            <input className={inputCls} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </Field>
          {err && <p className="rounded-xl bg-red-500/8 px-4 py-3 text-sm text-red-600">{err}</p>}
          <Button size="lg" className="w-full" type="submit" disabled={busy || !ready}>
            {!ready ? "Checking your link…" : busy ? "Saving…" : "Save new password"} <ArrowRight size={18} />
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
