"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { CodeState } from "@/app/twostep-actions";
import { BackupCodes } from "./BackupCodes";

/**
 * One box for a 6-digit code (it sends itself once all six are typed or pasted, and phones offer the code from the
 * email or SMS keyboard), or a backup code like "k7m2-x9qp" when `allowBackup` is on and the visitor switches to it.
 * The 6 digits show in six boxes over the one real input; a wrong code shakes them. When the action answers
 * `passed`, a "You're in" screen plays and then the browser goes to `finish`, which completes the sign-in.
 */
export function CodeForm({
  action,
  submit = "Verify",
  resend,
  resendIn = 0,
  allowBackup = false,
  restart,
  doneLabel,
  onSuccess,
  finish,
  passedAlready = false,
  name,
  welcome,
}: {
  action: (s: CodeState, fd: FormData) => Promise<CodeState>;
  submit?: string;
  /** "Send a new code" (emailed codes). */
  resend?: () => Promise<CodeState>;
  /** Seconds until a new code can be asked for. */
  resendIn?: number;
  allowBackup?: boolean;
  /** Where "Sign in again" goes when the step has timed out. */
  restart?: string;
  doneLabel?: string;
  /** Called after a success message (e.g. to refresh the page behind it). */
  onSuccess?: () => void;
  /** Where to go after the "You're in" screen (the action answered `passed`). */
  finish?: string;
  /** The right code was already entered (the page was reloaded): show the "You're in" screen straight away. */
  passedAlready?: boolean;
  /** First name for the "You're in" screen. */
  name?: string;
  /** A brand-new account: "Welcome to CheckInn" instead of "Welcome back". */
  welcome?: "signup" | "back";
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [resent, setResent] = useState<CodeState>(undefined);
  const [resending, setResending] = useState(false);
  const [backup, setBackup] = useState(false);
  const [value, setValue] = useState("");
  const [wait, setWait] = useState(resendIn);
  const [total, setTotal] = useState(resendIn || 60);
  const [bad, setBad] = useState(false);
  const [focused, setFocused] = useState(false);
  const [done, setDone] = useState(passedAlready);
  const input = useRef<HTMLInputElement>(null);
  const passed = passedAlready || Boolean(state?.passed);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (state?.success) onSuccess?.();
  }, [state, onSuccess]);

  // After a wrong code: the boxes shake red, then clear with the cursor back, ready for the next try.
  // (Only if the boxes still hold the wrong code: someone quick may already be typing the next one.)
  useEffect(() => {
    if (!state?.error) return;
    const wrong = input.current?.value;
    setBad(true);
    const t = setTimeout(() => {
      setBad(false);
      setValue((v) => (v === wrong ? "" : v));
      input.current?.focus();
    }, 550);
    return () => clearTimeout(t);
  }, [state]);

  // The right code: the boxes bounce, then the "You're in" screen.
  useEffect(() => {
    if (!state?.passed) return;
    const t = setTimeout(() => setDone(true), 650);
    return () => clearTimeout(t);
  }, [state]);

  if (state?.backupCodes) return <BackupCodes codes={state.backupCodes} done={state.done} doneLabel={doneLabel} />;

  const send = (v: string) => {
    const fd = new FormData();
    fd.set("code", v);
    startTransition(() => formAction(fd));
  };
  const message = resent ?? state;
  const boxes = !backup;

  return (
    <>
    {done && finish && <SignedIn finish={finish} name={name} welcome={welcome} />}
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value) send(value);
      }}
      className="space-y-4"
    >
      <div className={boxes ? `otp-boxes relative grid grid-cols-6 gap-2 ${bad ? "is-bad" : ""} ${passed ? "is-good" : ""}` : ""}>
      <input
        ref={input}
        name="code"
        aria-label={backup ? "Backup code" : "6-digit code"}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        readOnly={passed}
        onChange={(e) => {
          let raw = e.target.value;
          // Typing over a wrong code (it's still in the boxes for a moment) starts a new one.
          if (bad && !backup && raw.length > value.length && raw.startsWith(value)) raw = raw.slice(value.length);
          if (bad) setBad(false);
          const v = backup ? raw.slice(0, 9) : raw.replace(/\D/g, "").slice(0, 6);
          setValue(v);
          setResent(undefined);
          if (!backup && v.length === 6 && !pending) send(v);
        }}
        inputMode={backup ? "text" : "numeric"}
        autoComplete={backup ? "off" : "one-time-code"}
        autoCapitalize="off"
        spellCheck={false}
        autoFocus
        placeholder={backup ? "xxxx-xxxx" : undefined}
        className={
          boxes
            ? "absolute inset-0 z-10 h-full w-full cursor-text opacity-0 text-base"
            : "w-full rounded-2xl border border-black/10 bg-white px-4 py-4 text-center font-mono text-3xl font-semibold tracking-[0.45em] text-ink outline-none placeholder:text-black/20 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
        }
      />
      {boxes &&
        Array.from({ length: 6 }, (_, i) => {
          const ch = value[i];
          const on = focused && !passed && i === Math.min(value.length, 5);
          return (
            <div key={i} aria-hidden="true" style={{ "--i": i } as React.CSSProperties} className={`otp-box ${on ? "is-on" : ""}`}>
              {ch && <span key={`${i}-${ch}`} className="otp-digit">{ch}</span>}
            </div>
          );
        })}
      </div>
      {message?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {message.error}
          {message.expired && restart && (
            <>
              {" "}
              <Link href={restart} className="font-semibold underline">Sign in again</Link>
            </>
          )}
        </p>
      )}
      {message?.success && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{message.success}</p>}
      <button
        disabled={pending || !value || passed}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {submit}
      </button>
      {resend && (
        <p className="flex items-center justify-center gap-2 text-center text-sm text-muted">
          {wait > 0 && (
            <svg viewBox="0 0 22 22" className="h-5 w-5 -rotate-90" aria-hidden="true">
              <circle cx="11" cy="11" r="9" fill="none" strokeWidth="3" className="stroke-black/10" />
              <circle cx="11" cy="11" r="9" fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray="57" strokeDashoffset={57 * (1 - wait / total)} className="stroke-brand-500 transition-[stroke-dashoffset] duration-1000 ease-linear" />
            </svg>
          )}
          <span>Didn&apos;t get it?</span>
          <button
            type="button"
            disabled={wait > 0 || resending}
            onClick={async () => {
              setResending(true);
              const r = await resend();
              setResending(false);
              setResent(r);
              setValue("");
              if (!r?.error) {
                setWait(60);
                setTotal(60);
              } else {
                const m = r.error.match(/wait (\d+) seconds/);
                if (m) {
                  setWait(Number(m[1]));
                  setTotal(Math.max(60, Number(m[1])));
                }
              }
            }}
            className="font-semibold text-brand-600 disabled:text-muted"
          >
            {resending ? "Sending…" : wait > 0 ? `Send a new code in ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}` : "Send a new code"}
          </button>
        </p>
      )}
      {allowBackup && (
        <p className="text-center text-sm">
          <button
            type="button"
            onClick={() => {
              setBackup((b) => !b);
              setValue("");
              input.current?.focus();
            }}
            className="font-semibold text-brand-600"
          >
            {backup ? "Use a code from the app instead" : "Lost your phone? Use a backup code"}
          </button>
        </p>
      )}
    </form>
    </>
  );
}

/** "You're in": a check pops with a gold burst, then the browser moves on (or sooner with Continue). */
function SignedIn({ finish, name, welcome }: { finish: string; name?: string; welcome?: "signup" | "back" }) {
  useEffect(() => {
    const t = setTimeout(() => window.location.assign(finish), 2400);
    return () => clearTimeout(t);
  }, [finish]);
  return (
    <div role="status" className="otp-done fixed inset-0 z-[90] flex flex-col items-center justify-center bg-cream px-6 text-center">
      <div className="relative h-28 w-28">
        <span className="otp-halo absolute inset-0 rounded-full border-[3px] border-gold-400" />
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} style={{ "--a": `${i * 30}deg` } as React.CSSProperties} className={`otp-spark ${i % 2 ? "bg-gold-400" : "bg-brand-500"}`} />
        ))}
        <svg viewBox="0 0 112 112" className="h-full w-full">
          <circle className="otp-disc fill-brand-600" cx="56" cy="56" r="52" />
          <path className="otp-tick" d="M34 58l15 15 30-32" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h2 className="otp-rise mt-7 font-display text-3xl font-bold" style={{ animationDelay: ".55s" }}>You&apos;re in</h2>
      <p className="otp-rise mt-1.5 text-muted" style={{ animationDelay: ".65s" }}>
        {welcome === "signup" ? "Welcome to CheckInn" : "Welcome back"}
        {name ? `, ${name}` : ""}.
      </p>
      <span className="otp-rise mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-[13px] font-semibold text-brand-600" style={{ animationDelay: ".8s" }}>
        <Check className="h-3.5 w-3.5" /> This device is remembered for 30 days
      </span>
      <a href={finish} className="otp-rise mt-8 w-full max-w-sm rounded-xl bg-brand-600 py-3 font-semibold text-white" style={{ animationDelay: ".95s" }}>
        Continue
      </a>
    </div>
  );
}
