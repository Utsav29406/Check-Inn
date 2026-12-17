"use server";

import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { sendAuthenticatorChanged } from "@/lib/email";
import { requestSummary } from "@/lib/limits";
import {
  CODE_LIMITS,
  TOTP_LIMIT,
  accountContact,
  checkEmailCode,
  checkSecondFactor,
  clearPending,
  clearSetup,
  disableAuthenticator,
  enableAuthenticator,
  finishSignIn,
  getPending,
  groupedKey,
  hasAuthenticator,
  matchTotp,
  maskEmail,
  newBackupCodesFor,
  otpauthUrl,
  sendEmailCode,
  setupSecret,
  startSetup,
  updatePending,
  verifyPath,
  type Kind,
  type Pending,
} from "@/lib/twostep";

export type CodeState = { error?: string; success?: string; expired?: boolean; backupCodes?: string[]; done?: string; passed?: boolean } | undefined;
export type SetupState = { error?: string; qr?: string; key?: string } | undefined;

const code = (fd: FormData) => String(fd.get("code") ?? "").trim().slice(0, 20);
const EXPIRED: CodeState = { error: "This sign-in timed out. Please sign in again.", expired: true };
const WRONG = "That code isn't right. Please check it and try again.";
const LOCKED = `Too many wrong codes. Please wait ${TOTP_LIMIT.minutes} minutes and try again.`;

async function alertChange(kind: Kind, id: number, on: boolean) {
  const who = await accountContact(kind, id);
  const where = await requestSummary();
  if (who) after(() => sendAuthenticatorChanged({ to: who.email, name: who.name, on, admin: kind === "admin", ...where }));
}

async function qrFor(secretB32: string, email: string, admin: boolean) {
  return QRCode.toString(otpauthUrl(secretB32, email, admin), { type: "svg", margin: 1, color: { dark: "#061f19", light: "#ffffff" } });
}

// ---------- The code step of signing in ----------

/** A customer's code was right: the page plays its success screen, then /verify/finish signs them in. */
async function pass(p: Pending, via: "email" | "totp"): Promise<CodeState> {
  await updatePending({ ...p, stage: "passed", via, codeId: undefined });
  return { passed: true };
}

async function verify(kind: Kind, fd: FormData): Promise<CodeState> {
  const p = await getPending(kind);
  if (!p) return EXPIRED;
  if (p.stage === "passed") return { passed: true };
  const input = code(fd);
  if (!input) return { error: "Please enter the code." };

  if (p.stage === "email") {
    const r = p.codeId ? await checkEmailCode(kind, p.id, p.codeId, input) : "used";
    if (r === "wrong") return { error: WRONG };
    if (r === "used") return { error: `This code has expired or was tried too many times. Tap "Send a new code".` };
    if (kind === "user") return pass(p, "email");
    // An admin without the app: email confirmed, now set the app up.
    await startSetup("admin");
    await updatePending({ ...p, stage: "setup", codeId: undefined });
    redirect(verifyPath("admin"));
  }

  if (p.stage === "totp") {
    const r = await checkSecondFactor(kind, p.id, input);
    if (r === "locked") return { error: LOCKED };
    if (r === "wrong") return { error: WRONG };
    if (kind === "user") return pass(p, "totp");
    redirect(await finishSignIn(p, { remember: false }));
  }

  // stage "setup" (admins): the first code from the newly scanned app turns it on and the backup codes are shown once.
  // No cookie changes here (they'd refresh the page and hide the codes): "Open the admin panel" finishes the sign-in
  // at /admin/verify/finish.
  const s = await setupSecret(kind);
  if (!s) return EXPIRED;
  if (await hasAuthenticator(kind, p.id)) redirect("/admin/verify/finish");
  const step = matchTotp(s, input.replace(/\s/g, ""));
  if (step === null) return { error: "That code doesn't match. Make sure you scanned this QR code, and use the newest code from the app." };
  const backupCodes = await enableAuthenticator(kind, p.id, s, step);
  await alertChange(kind, p.id, true);
  return { backupCodes, done: "/admin/verify/finish" };
}

export async function verifyUserCode(_: CodeState, fd: FormData) {
  return verify("user", fd);
}
export async function verifyAdminCode(_: CodeState, fd: FormData) {
  return verify("admin", fd);
}

async function resend(kind: Kind): Promise<CodeState> {
  const p = await getPending(kind);
  if (!p) return EXPIRED;
  if (p.stage !== "email") return { error: "A new code can only be emailed at this step." };
  const r = await sendEmailCode(kind, p.id);
  if ("wait" in r) return { error: `Please wait ${r.wait} seconds before asking for another code.` };
  if ("tooMany" in r) return { error: "Too many codes asked for. Please wait an hour, or try again later." };
  await updatePending({ ...p, codeId: r.codeId, sendFailed: !r.sent });
  if (!r.sent) return { error: "We couldn't send the email just now. Please try again in a minute." };
  const who = await accountContact(kind, p.id);
  return { success: `New code sent to ${maskEmail(who.email)}. It works for ${CODE_LIMITS.minutes} minutes.` };
}
export async function resendUserCode() {
  return resend("user");
}
export async function resendAdminCode() {
  return resend("admin");
}

export async function cancelUserSignIn() {
  await clearPending("user");
  await clearSetup("user");
  redirect("/login");
}
export async function cancelAdminSignIn() {
  await clearPending("admin");
  await clearSetup("admin");
  redirect("/admin/login");
}

// ---------- A customer's authenticator app (Profile → Two-step sign-in) ----------

async function me() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account/security");
  return user;
}

/** A fresh secret to scan: shown as a QR code and as a key to type. */
export async function startUserSetup(): Promise<SetupState> {
  const user = await me();
  if (await hasAuthenticator("user", user.id)) return { error: "The authenticator app is already on." };
  const s = await startSetup("user");
  return { qr: await qrFor(s, user.email, false), key: groupedKey(s) };
}

export async function confirmUserSetup(_: CodeState, fd: FormData): Promise<CodeState> {
  const user = await me();
  const s = await setupSecret("user");
  if (!s) return { error: "This setup timed out. Please start again.", expired: true };
  const step = matchTotp(s, code(fd).replace(/\s/g, ""));
  if (step === null) return { error: "That code doesn't match. Make sure you scanned this QR code, and use the newest code from the app." };
  const backupCodes = await enableAuthenticator("user", user.id, s, step);
  await clearSetup("user");
  await alertChange("user", user.id, true);
  // No revalidate here: it would re-render the page behind the backup codes and hide them. "Done" reloads it.
  return { backupCodes, done: "/account/security" };
}

/** Turning it off needs a current code (or a backup code), so a borrowed signed-in phone can't do it. */
export async function turnOffUserAuthenticator(_: CodeState, fd: FormData): Promise<CodeState> {
  const user = await me();
  const r = await checkSecondFactor("user", user.id, code(fd));
  if (r === "locked") return { error: LOCKED };
  if (r === "wrong") return { error: WRONG };
  await disableAuthenticator("user", user.id);
  await alertChange("user", user.id, false);
  revalidatePath("/account", "layout");
  return { success: "Authenticator app turned off. New devices will get a code by email." };
}

export async function newUserBackupCodes(_: CodeState, fd: FormData): Promise<CodeState> {
  const user = await me();
  const r = await checkSecondFactor("user", user.id, code(fd));
  if (r === "locked") return { error: LOCKED };
  if (r === "wrong") return { error: WRONG };
  const backupCodes = await newBackupCodesFor("user", user.id);
  return { backupCodes, done: "/account/security" };
}

/** The admin setup page's QR code (the secret was made when the emailed code was confirmed). */
export async function adminSetupQr() {
  const p = await getPending("admin");
  const s = await setupSecret("admin");
  if (!p || p.stage !== "setup" || !s) return null;
  const who = await accountContact("admin", p.id);
  return { qr: await qrFor(s, who.email, true), key: groupedKey(s) };
}
