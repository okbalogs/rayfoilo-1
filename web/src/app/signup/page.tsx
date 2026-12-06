"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MailCheck } from "lucide-react";
import { useState } from "react";
import { AuthShell } from "@/components/AuthShell";
import { GoogleButton } from "@/components/GoogleButton";
import { Button, Field, inputCls } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password";
import { useStore } from "@/lib/store";

export default function SignUp() {
  const { actions } = useStore();
  const router = useRouter();
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", confirm: "", agree: false });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.firstName.trim() || !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("Add your first name and a valid email.");
    const phone = f.phone.replace(/[\s-]/g, "");
    if (phone && !/^(\+?234|0)[789][01]\d{8}$/.test(phone)) return setErr("Enter a Nigerian mobile number, e.g. 0803 123 4567.");
    const problem = passwordProblem(f.password);
    if (problem) return setErr(problem);
    if (f.password !== f.confirm) return setErr("Passwords don't match.");
    if (!f.agree) return setErr("Please accept the Terms and Privacy Policy.");
    setErr("");
    setBusy(true);
    try {
      const session = await api.signup({ firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(), password: f.password, ...(phone ? { phone } : {}) });
      // Email confirmation is on: the link in the email finishes sign-up.
      if (!session) return setSentTo(f.email.trim());
      actions.startSession(session);
      router.push("/onboarding");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  if (sentTo)
    return (
      <AuthShell>
        <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-mint-surface text-ink-800">
          <MailCheck size={26} />
        </div>
        <h2 className="heading text-[2.4rem] leading-none sm:text-5xl">Check your email</h2>
        <p className="mt-3 text-fg-2">
          We sent a confirmation link to <span className="font-semibold text-fg">{sentTo}</span>. Open it to finish creating your account, then log in.
        </p>
        <p className="mt-6 text-sm text-fg-2">No email after a few minutes? Check spam, or sign up again with the right address. If you already have an account with this email, log in or reset your password instead.</p>
        <Link href="/signin" className="mt-8 inline-flex items-center gap-2 font-semibold text-ink-800 underline underline-offset-4">
          Go to log in <ArrowRight size={16} />
        </Link>
      </AuthShell>
    );

  return (
    <AuthShell>
      <div className="mb-3 self-start rounded-full bg-mint-surface px-3 py-1 text-sm font-semibold text-ink-800">Step 1 of 6</div>
      <h2 className="heading text-[2.4rem] leading-none sm:text-5xl">Create your account</h2>
      <p className="mt-2 text-fg-2">Plan your money and build financial discipline. Free forever on Junior.</p>
      <div className="mt-8 space-y-5">
        <GoogleButton
          label="Sign up with Google"
          legal
          onError={setErr}
          onSession={async (session) => {
            actions.startSession(session);
            const vault = await api.getVault().catch(() => null);
            if (vault?.data?.accounts?.length) {
              actions.applyRemote(vault.data, vault.version);
              router.push("/app");
            } else router.push("/onboarding");
          }}
        />
      </div>
      <form onSubmit={submit} className="mt-5 space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <Field label="First name">
            <input className={inputCls} value={f.firstName} onChange={set("firstName")} autoComplete="given-name" />
          </Field>
          <Field label="Last name">
            <input className={inputCls} value={f.lastName} onChange={set("lastName")} autoComplete="family-name" />
          </Field>
        </div>
        <Field label="Email">
          <input className={inputCls} type="email" value={f.email} onChange={set("email")} autoComplete="email" />
        </Field>
        <Field label="Phone number (optional)" hint="Used for account recovery. We never share it.">
          <input className={inputCls} type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" placeholder="0803 123 4567" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
          <Field label="Password" hint={PASSWORD_HINT}>
            <input className={inputCls} type="password" value={f.password} onChange={set("password")} autoComplete="new-password" />
          </Field>
          <Field label="Confirm password">
            <input className={inputCls} type="password" value={f.confirm} onChange={set("confirm")} autoComplete="new-password" />
          </Field>
        </div>
        <label className="flex items-start gap-3 text-sm text-fg-2">
          <input type="checkbox" checked={f.agree} onChange={set("agree")} className="mt-0.5 h-5 w-5 shrink-0 accent-[#072B24]" />
          <span>
            I agree to RAYFOLIO&apos;s{" "}
            <Link href="/terms" className="font-semibold text-fg underline underline-offset-2">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-semibold text-fg underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {err && <p className="rounded-xl bg-red-500/8 px-4 py-3 text-sm text-red-600">{err}</p>}
        <Button size="lg" className="w-full" type="submit" disabled={busy}>
          {busy ? "Creating your account…" : "Create account & start planning"} <ArrowRight size={18} />
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-fg-2">
        Already have an account?{" "}
        <Link href="/signin" className="font-semibold text-fg underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
