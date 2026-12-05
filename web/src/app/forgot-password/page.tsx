"use client";

import Link from "next/link";
import { ArrowRight, MailCheck } from "lucide-react";
import { useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, inputCls } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr("Enter the email you signed up with.");
    setErr("");
    setBusy(true);
    try {
      await api.requestPasswordReset(email.trim());
      setSent(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      {sent ? (
        <>
          <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-mint-surface text-ink-800">
            <MailCheck size={26} />
          </div>
          <h2 className="heading text-[2.4rem] leading-none sm:text-5xl">Check your email</h2>
          <p className="mt-3 text-fg-2">
            If <span className="font-semibold text-fg">{email.trim()}</span> has a RAYFOLIO account, a link to set a new password is on its way.
          </p>
        </>
      ) : (
        <>
          <div className="mb-3 self-start rounded-full bg-mint-surface px-3 py-1 text-sm font-semibold text-ink-800">Reset password</div>
          <h2 className="heading text-[2.4rem] leading-none sm:text-5xl">Forgot your password?</h2>
          <p className="mt-2 text-fg-2">We&apos;ll email you a link to choose a new one.</p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <Field label="Email address">
              <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </Field>
            {err && <p className="rounded-xl bg-red-500/8 px-4 py-3 text-sm text-red-600">{err}</p>}
            <Button size="lg" className="w-full" type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send reset link"} <ArrowRight size={18} />
            </Button>
          </form>
        </>
      )}
      <p className="mt-8 text-center text-sm text-fg-2">
        Remembered it?{" "}
        <Link href="/signin" className="font-semibold text-fg underline underline-offset-4">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
