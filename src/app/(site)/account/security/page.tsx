import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AuthenticatorSettings } from "@/components/twostep/AuthenticatorSettings";
import { getCurrentUser } from "@/lib/auth";
import { backupCodesLeft, hasAuthenticator } from "@/lib/twostep";

export const dynamic = "force-dynamic";
export const metadata = { title: "Two-step sign-in | CheckInn" };

export default async function SecurityPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/security");
  const on = await hasAuthenticator("user", user.id);
  return (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-8 sm:px-6 md:py-12">
      <Link href="/account" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">
        <ChevronLeft className="h-4 w-4" /> Profile
      </Link>
      <h1 className="mt-3 font-display text-3xl font-bold">Two-step sign-in</h1>
      <p className="mt-2 text-muted">Keeps your account safe even if someone gets your password.</p>
      <AuthenticatorSettings on={on} backupLeft={on ? await backupCodesLeft("user", user.id) : 0} />
    </div>
  );
}
