import { redirect } from "next/navigation";
import { AdminAuthCard } from "@/components/admin/AdminAuthCard";
import { CodeForm } from "@/components/twostep/CodeForm";
import { CODE_LIMITS, accountContact, getPending, maskEmail, resendWait } from "@/lib/twostep";
import { adminSetupQr, cancelAdminSignIn, resendAdminCode, verifyAdminCode } from "@/app/twostep-actions";

export const dynamic = "force-dynamic";

/**
 * The admin's second step. With the authenticator app: its code. Without it yet: an emailed code first, then a QR
 * code to scan, whose first code turns the app on (and shows the backup codes once).
 */
export default async function AdminVerifyPage() {
  const p = await getPending("admin");
  if (!p) redirect("/admin/login");
  const who = await accountContact("admin", p.id);
  const setup = p.stage === "setup" ? await adminSetupQr() : null;

  const cancel = (
    <form action={cancelAdminSignIn} className="mt-5 text-center">
      <button className="text-sm font-semibold text-muted hover:text-ink">Cancel and start over</button>
    </form>
  );

  if (p.stage === "email")
    return (
      <AdminAuthCard
        title="Check your email"
        subtitle={p.sendFailed ? "We couldn't send your code. Tap “Send a new code” to try again." : `We sent a 6-digit code to ${maskEmail(who.email)}. It works for ${CODE_LIMITS.minutes} minutes. Next, you'll set up an authenticator app.`}
      >
        <CodeForm action={verifyAdminCode} resend={resendAdminCode} resendIn={p.sendFailed ? 0 : await resendWait("admin", p.id)} restart="/admin/login" submit="Continue" />
        {cancel}
      </AdminAuthCard>
    );

  if (p.stage === "setup")
    return (
      <AdminAuthCard title="Set up your authenticator" subtitle="Every admin signs in with a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…).">
        {setup ? (
          <>
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>In the app, tap <b className="text-ink">+</b> and scan this QR code.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <div className="mx-auto w-48 rounded-2xl bg-white p-2 ring-1 ring-black/10" dangerouslySetInnerHTML={{ __html: setup.qr }} />
            <p className="mt-3 text-center text-xs text-muted">
              Can&apos;t scan? Enter this key: <span className="block font-mono text-sm font-semibold tracking-wider text-ink select-all">{setup.key}</span>
            </p>
            <div className="mt-5">
              <CodeForm action={verifyAdminCode} restart="/admin/login" submit="Turn on and sign in" doneLabel="I've saved them. Open the admin panel" />
            </div>
          </>
        ) : (
          <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">This setup timed out. Please sign in again.</p>
        )}
        {cancel}
      </AdminAuthCard>
    );

  return (
    <AdminAuthCard title="Enter your app code" subtitle="Open your authenticator app and enter the 6-digit code for CheckInn Admin.">
      <CodeForm action={verifyAdminCode} allowBackup restart="/admin/login" submit="Verify and sign in" />
      {cancel}
    </AdminAuthCard>
  );
}
