"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, MailCheck, ShieldCheck, Smartphone } from "lucide-react";
import { confirmUserSetup, newUserBackupCodes, startUserSetup, turnOffUserAuthenticator, type SetupState } from "@/app/twostep-actions";
import { CodeForm } from "./CodeForm";

/** Profile → Two-step sign-in: the always-on email code, and the optional authenticator app. */
export function AuthenticatorSettings({ on, backupLeft }: { on: boolean; backupLeft: number }) {
  const router = useRouter();
  const [setup, setSetup] = useState<SetupState>(undefined);
  const [starting, start] = useTransition();
  const [panel, setPanel] = useState<"off" | "codes" | null>(null);

  return (
    <div className="mt-6 space-y-4">
      <section className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-black/5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <MailCheck className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-semibold">Email code on new devices</h2>
          <p className="mt-1 text-sm text-muted">
            {on
              ? "Replaced by your authenticator app while it's on."
              : "On for everyone. The first time you sign in on a new phone or browser, we email you a code. That device is then remembered for 30 days."}
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/5">
        <div className="flex gap-4">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${on ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600"}`}>
            {on ? <ShieldCheck className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold">Authenticator app</h2>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${on ? "bg-brand-100 text-brand-700" : "bg-sand text-muted"}`}>
                {on ? "On" : "Optional"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {on
                ? `New devices ask for a code from your app instead of an email. ${backupLeft} backup code${backupLeft === 1 ? "" : "s"} left.`
                : "Stronger than email: new devices need a code from an app on your phone, like Google Authenticator, Microsoft Authenticator or Authy."}
            </p>
          </div>
        </div>

        {!on && !setup?.qr && (
          <>
            {setup?.error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{setup.error}</p>}
            <button
              type="button"
              disabled={starting}
              onClick={() => start(async () => setSetup(await startUserSetup()))}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white disabled:opacity-60"
            >
              {starting && <Loader2 className="h-4 w-4 animate-spin" />} Turn on authenticator app
            </button>
          </>
        )}

        {setup?.qr && (
          <div className="mt-5 border-t border-black/5 pt-5">
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>Open your authenticator app, tap <b className="text-ink">+</b>, and scan this QR code.</li>
              <li>Enter the 6-digit code the app shows for CheckInn.</li>
            </ol>
            <div className="mx-auto w-48 rounded-2xl bg-white p-2 ring-1 ring-black/10" dangerouslySetInnerHTML={{ __html: setup.qr }} />
            <p className="mt-3 text-center text-xs text-muted">
              On this phone, or can&apos;t scan? Add this key in the app:
              <span className="mt-1 block font-mono text-sm font-semibold tracking-wider text-ink select-all">{setup.key}</span>
            </p>
            <div className="mt-5">
              <CodeForm action={confirmUserSetup} submit="Turn on" doneLabel="Done" restart="/account/security" />
            </div>
          </div>
        )}

        {on && !setup?.qr && (
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPanel(panel === "codes" ? null : "codes")} className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold ${panel === "codes" ? "border-brand-500 bg-brand-50" : "border-black/10"}`}>
              <KeyRound className="h-4 w-4" /> New backup codes
            </button>
            <button type="button" onClick={() => setPanel(panel === "off" ? null : "off")} className={`rounded-xl border py-2.5 text-sm font-semibold text-red-700 ${panel === "off" ? "border-red-300 bg-red-50" : "border-black/10"}`}>
              Turn off
            </button>
          </div>
        )}
        {on && panel && (
          <div className="mt-5 border-t border-black/5 pt-5">
            <p className="mb-3 text-sm text-muted">
              {panel === "off" ? "To turn it off, enter a code from your app (or a backup code)." : "Enter a code from your app. Your old backup codes will stop working."}
            </p>
            <CodeForm
              key={panel}
              action={panel === "off" ? turnOffUserAuthenticator : newUserBackupCodes}
              submit={panel === "off" ? "Turn off authenticator" : "Make new codes"}
              allowBackup
              doneLabel="Done"
              onSuccess={() => router.refresh()}
            />
          </div>
        )}
      </section>
    </div>
  );
}
