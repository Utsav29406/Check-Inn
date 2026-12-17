"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { CodeState } from "@/app/twostep-actions";
import { BackupCodes } from "./BackupCodes";

/**
 * One box for a 6-digit code (it sends itself once all six are typed or pasted, and phones offer the code from the
 * email or SMS keyboard), or a backup code like "k7m2-x9qp" when `allowBackup` is on and the visitor switches to it.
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
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [resent, setResent] = useState<CodeState>(undefined);
  const [resending, setResending] = useState(false);
  const [backup, setBackup] = useState(false);
  const [value, setValue] = useState("");
  const [wait, setWait] = useState(resendIn);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (state?.success) onSuccess?.();
  }, [state, onSuccess]);

  // After a wrong code: clear the box and put the cursor back, ready for the next try.
  useEffect(() => {
    if (state?.error) {
      setValue("");
      input.current?.focus();
    }
  }, [state]);

  if (state?.backupCodes) return <BackupCodes codes={state.backupCodes} done={state.done} doneLabel={doneLabel} />;

  const send = (v: string) => {
    const fd = new FormData();
    fd.set("code", v);
    startTransition(() => formAction(fd));
  };
  const message = resent ?? state;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value) send(value);
      }}
      className="space-y-4"
    >
      <input
        ref={input}
        name="code"
        aria-label={backup ? "Backup code" : "6-digit code"}
        value={value}
        onChange={(e) => {
          const v = backup ? e.target.value.slice(0, 9) : e.target.value.replace(/\D/g, "").slice(0, 6);
          setValue(v);
          setResent(undefined);
          if (!backup && v.length === 6 && !pending) send(v);
        }}
        inputMode={backup ? "text" : "numeric"}
        autoComplete={backup ? "off" : "one-time-code"}
        autoCapitalize="off"
        spellCheck={false}
        autoFocus
        placeholder={backup ? "xxxx-xxxx" : "••••••"}
        className="w-full rounded-2xl border border-black/10 bg-white px-4 py-4 text-center font-mono text-3xl font-semibold tracking-[0.45em] text-ink outline-none placeholder:text-black/20 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
      />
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
        disabled={pending || !value}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {submit}
      </button>
      {resend && (
        <p className="text-center text-sm text-muted">
          Didn&apos;t get it?{" "}
          <button
            type="button"
            disabled={wait > 0 || resending}
            onClick={async () => {
              setResending(true);
              const r = await resend();
              setResending(false);
              setResent(r);
              setValue("");
              if (!r?.error) setWait(60);
              else {
                const m = r.error.match(/wait (\d+) seconds/);
                if (m) setWait(Number(m[1]));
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
  );
}
