"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AuthShell } from "@/components/AuthShell";
import { GoogleButton } from "@/components/GoogleButton";
import { Button, Field, inputCls } from "@/components/ui";
import { api, ApiError, type Session } from "@/lib/api";
import { NATIVE, rememberMe, setRememberMe, takeIdleNote } from "@/lib/device";
import { useStore } from "@/lib/store";

const noSubscribe = () => () => {};

export default function SignIn() {
  const { state, actions } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // "Keep me signed in": what this browser last chose (ticked by default), until changed here.
  const stored = useSyncExternalStore(noSubscribe, rememberMe, () => true);
  const [choice, setChoice] = useState<boolean | null>(null);
  const remember = choice ?? stored;
  const [idleNote, setIdleNote] = useState(false);
  useEffect(() => {
    if (takeIdleNote()) queueMicrotask(() => setIdleNote(true));
  }, []);

  const linkChecked = useRef(false);

  async function finish(session: Session) {
    const sameDevice = !state.user || state.user.email === session.user.email;
    actions.startSession(session);
    // Bring down this account's data before deciding where to go.
    const vault = await api.getVault().catch(() => null);
    if (vault?.data?.accounts?.length) {
      actions.applyRemote(vault.data, vault.version);
      router.push("/app");
    } else router.push(sameDevice && state.accounts.length ? "/app" : "/onboarding");
  }

  // Arriving from the confirmation email: Supabase reads the session from the link.
  useEffect(() => {
    if (!state.hydrated || linkChecked.current) return;
    linkChecked.current = true;
    if (!/access_token|code=|error_description/.test(window.location.hash + window.location.search)) return;
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const linkError = params.get("error_description");
    if (linkError) {
      queueMicrotask(() => setErr(linkError.includes("expired") ? "That link has expired. Log in, or sign up again to get a new one." : linkError));
      return;
    }
    queueMicrotask(() => setBusy(true));
    api
      .sessionFromLink()
      .then((s) => (s ? finish(s) : setBusy(false)))
      .catch((e) => {
        setErr(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
        setBusy(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, after hydration
  }, [state.hydrated]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@") || !password) return setErr("Enter your email and password.");
    setErr("");
    setBusy(true);
    setRememberMe(remember);
    try {
      await finish(await api.signin({ email: email.trim(), password }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-3 self-start rounded-full bg-mint-surface px-3 py-1 text-sm font-semibold text-ink-800">Welcome back</div>
      <h2 className="heading text-[2.4rem] leading-none sm:text-5xl">Log in</h2>
      <p className="mt-2 text-fg-2">Your wallets have been waiting. Quietly, as promised.</p>
      {idleNote && <p className="mt-6 rounded-xl bg-mint-surface px-4 py-3 text-sm text-fg-2">You were logged out because RAYFOLIO wasn&apos;t used on this browser for 30 days. Your records are safe; log in to continue.</p>}
      {!NATIVE && (
        <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[#041814]"
            checked={remember}
            onChange={(e) => {
              setChoice(e.target.checked);
              setRememberMe(e.target.checked);
            }}
          />
          <span>
            <span className="font-semibold">Keep me signed in</span>
            <span className="block text-fg-3">Untick on a shared or public computer: you&apos;re logged out when the browser closes.</span>
          </span>
        </label>
      )}
      <div className="mt-5 space-y-5">
        <GoogleButton onSession={finish} onError={setErr} />
      </div>
      <form onSubmit={submit} className="mt-5 space-y-5">
        <Field label="Email address">
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </Field>
        <Field label="Password">
          <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
        <div className="-mt-2 text-right">
          <Link href="/forgot-password" className="text-sm font-semibold text-ink-800 underline underline-offset-4">
            Forgot password?
          </Link>
        </div>
        {err && <p className="rounded-xl bg-red-500/8 px-4 py-3 text-sm text-red-600">{err}</p>}
        <Button size="lg" className="w-full" type="submit" disabled={busy}>
          {busy ? "Logging in…" : "Log in"} <ArrowRight size={18} />
        </Button>
      </form>
      <div className="mt-10 rounded-2xl bg-mint-surface p-5">
        <div className="text-sm text-fg-2">New to RAYFOLIO? Start with your personalised AI allocation plan.</div>
        <Link href="/signup" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-ink-800 underline underline-offset-4">
          Create free account <ArrowRight size={14} />
        </Link>
      </div>
    </AuthShell>
  );
}
