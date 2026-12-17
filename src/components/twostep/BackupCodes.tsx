"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";

/** Shown once, right after the authenticator is turned on (or new codes are made): each code signs in once. */
export function BackupCodes({ codes, done, doneLabel = "I've saved them" }: { codes: string[]; done?: string; doneLabel?: string }) {
  const [copied, setCopied] = useState(false);
  const text = `CheckInn backup codes\nEach code works once, if you can't use your authenticator app.\n\n${codes.join("\n")}\n`;
  return (
    <div>
      <p className="rounded-xl bg-gold-300/30 px-4 py-3 text-sm text-ink">
        <b>Save these backup codes somewhere safe.</b> If you lose your phone, each one lets you sign in once. They won&apos;t be shown again.
      </p>
      <ul aria-label="Backup codes" className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-sand/60 p-4 font-mono text-[15px] font-semibold tracking-wider text-ink">
        {codes.map((c) => (
          <li key={c} className="rounded-lg bg-white px-3 py-2 text-center">{c}</li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}
          className="flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white py-2.5 text-sm font-semibold"
        >
          {copied ? <Check className="h-4 w-4 text-brand-600" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy"}
        </button>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="checkinn-backup-codes.txt"
          className="flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white py-2.5 text-sm font-semibold"
        >
          <Download className="h-4 w-4" /> Download
        </a>
      </div>
      {done && (
        <Link href={done} className="mt-5 flex w-full items-center justify-center rounded-xl bg-brand-600 py-3 font-semibold text-white">
          {doneLabel}
        </Link>
      )}
    </div>
  );
}
