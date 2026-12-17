import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { CodeForm } from "@/components/twostep/CodeForm";
import { accountContact, getPending, maskEmail, resendWait, CODE_LIMITS } from "@/lib/twostep";
import { cancelUserSignIn, resendUserCode, verifyUserCode } from "@/app/twostep-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm it's you | CheckInn" };

/** The second step of signing in on a new device: a code from the email we just sent, or from the authenticator app. */
export default async function VerifyPage() {
  const p = await getPending("user");
  if (!p) redirect("/login");
  const who = await accountContact("user", p.id);
  const passed = p.stage === "passed";
  const email = passed ? p.via === "email" : p.stage === "email";

  return (
    <div className="flex justify-center px-5 pt-8 pb-10 md:py-16">
      <div className="w-full max-w-sm">
        {email ? (
          <MailArt />
        ) : (
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-900/20">
            <ShieldCheck className="h-7 w-7" />
          </span>
        )}
        <h1 className="mt-5 font-display text-3xl font-bold">{email ? "Check your email" : "Enter your app code"}</h1>
        <p className="mt-2 mb-7 text-muted">
          {email ? (
            p.sendFailed ? (
              <>We couldn&apos;t send your code just now. Tap &ldquo;Send a new code&rdquo; to try again.</>
            ) : (
              <>
                We sent a 6-digit code to <b className="text-ink">{maskEmail(who.email)}</b>. It works for {CODE_LIMITS.minutes} minutes.
              </>
            )
          ) : (
            <>Open your authenticator app and enter the 6-digit code for CheckInn.</>
          )}
        </p>
        <CodeForm
          action={verifyUserCode}
          resend={email && !passed ? resendUserCode : undefined}
          resendIn={email && !passed && !p.sendFailed ? await resendWait("user", p.id) : 0}
          allowBackup={!email}
          restart="/login"
          submit={p.welcome === "signup" ? "Confirm email" : "Verify and sign in"}
          finish="/verify/finish"
          passedAlready={passed}
          name={who?.name.split(" ")[0]}
          welcome={p.welcome === "signup" ? "signup" : "back"}
        />
        <p className="mt-6 rounded-xl bg-sand/60 px-4 py-3 text-xs leading-relaxed text-muted">
          We ask for a code the first time you sign in on a new phone or browser. This one will be remembered for 30 days.
        </p>
        <form action={cancelUserSignIn} className="mt-4 text-center">
          <button className="text-sm font-semibold text-muted hover:text-ink">Not you? Start over</button>
        </form>
      </div>
    </div>
  );
}

/** The email arriving: the envelope pops in, its flap opens, the letter rises and a "1" badge lands. */
function MailArt() {
  return (
    <div className="otp-mail relative isolate h-16 w-16" aria-hidden="true">
      <div className="otp-env absolute inset-x-0.5 inset-y-1.5 rounded-2xl bg-brand-600 shadow-lg shadow-brand-900/30" />
      <div className="otp-letter absolute inset-x-3 top-3 -z-10 grid h-8 place-items-center rounded-md bg-white font-mono text-[10px] font-bold tracking-wider text-brand-600">••• •••</div>
      <div className="otp-flap absolute inset-x-0.5 top-1.5 h-7 bg-brand-500" />
      <span className="otp-badge absolute -right-1 top-0 grid h-5 w-5 place-items-center rounded-full bg-gold-500 text-[11px] font-bold text-white">1</span>
    </div>
  );
}
