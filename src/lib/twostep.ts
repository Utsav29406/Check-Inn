import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { after } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { createSession, secret, setWelcome, type WelcomeKind } from "./auth";
import { createAdminSession } from "./admin";
import { query } from "./db";
import { emailEnabled, sendLoginCode, sendSignInAlert } from "./email";
import { requestSummary } from "./limits";

/*
 * Two-step sign-in. After the password (or Google) is right:
 *  - Customers on a device they've verified in the last 30 days go straight in.
 *  - Otherwise they enter a code: from their authenticator app if they've turned it on, or else one we email them.
 *    Once it's right, the device is remembered for 30 days.
 *  - Admins always enter an authenticator code. An admin without one confirms an emailed code, then sets the app up.
 * Between the two steps the visitor holds a short-lived signed "pending" cookie, never a session.
 */

export type Kind = "user" | "admin";
/** "passed": a customer entered the right code; /verify/finish signs them in once the success animation has played. */
export type Stage = "email" | "totp" | "setup" | "passed";

export interface Pending {
  kind: Kind;
  id: number;
  stage: Stage;
  /** How the first step was done, for the sign-in alert: "Email and password", "Continue with Google". */
  method: string;
  welcome: WelcomeKind;
  next: string;
  /** The emailed code waiting to be entered (login_codes.id). */
  codeId?: number;
  /** The email didn't go out: the page says so and offers Resend. */
  sendFailed?: boolean;
  /** No alert for a brand-new account (signup). */
  quiet?: boolean;
  /** For stage "passed": which code was entered, so the page behind the success screen stays the same. */
  via?: "email" | "totp";
}

const PENDING_MINUTES = 10;
const pendingCookie = (kind: Kind) => (kind === "admin" ? { name: "checkinn_admin_2fa", path: "/admin" } : { name: "checkinn_2fa", path: "/" });
const setupCookie = (kind: Kind) => (kind === "admin" ? { name: "checkinn_admin_totp_setup", path: "/admin" } : { name: "checkinn_totp_setup", path: "/" });
const cookieBase = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" };
const table = (kind: Kind) => (kind === "admin" ? "admins" : "users");
const accountKey = (kind: Kind, id: number) => `${kind}:${id}`;

/** Emailed codes: valid for 10 minutes, 5 tries each, one resend a minute and at most 5 an hour per account. */
export const CODE_LIMITS = { minutes: 10, tries: 5, resendSeconds: 60, perHour: 5 };
/** Wrong authenticator or backup codes allowed per account in 15 minutes. */
export const TOTP_LIMIT = { tries: 5, minutes: 15 };
const TRUST_DAYS = 30;

// ---------- Small crypto helpers ----------

const hmac = (s: string) => createHmac("sha256", secret()).update(s).digest("hex");
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
/** Authenticator secrets are stored encrypted (AES-256-GCM, key derived from AUTH_SECRET). */
const encKey = () => createHash("sha256").update(Buffer.concat([Buffer.from("checkinn-totp:"), secret()])).digest();
export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
export function decrypt(sealed: string) {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

// ---------- Authenticator app codes (TOTP, RFC 6238: 6 digits, 30-second steps, SHA-1) ----------

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32(buf: Buffer) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function unbase32(s: string) {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, "").toUpperCase()) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32(randomBytes(20));

export function totpCode(secretB32: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", unbase32(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The time step the code belongs to (allowing one step of clock drift either way), or null. */
export function matchTotp(secretB32: string, code: string, afterStep = -1) {
  if (!/^\d{6}$/.test(code)) return null;
  const now = Math.floor(Date.now() / 30_000);
  for (const step of [now, now - 1, now + 1]) {
    // A code that's been used once can't be used again (stops someone replaying a code they saw).
    if (step > afterStep && same(totpCode(secretB32, step), code)) return step;
  }
  return null;
}

export const otpauthUrl = (secretB32: string, email: string, admin: boolean) =>
  `otpauth://totp/${encodeURIComponent(`${admin ? "CheckInn Admin" : "CheckInn"}:${email}`)}?secret=${secretB32}&issuer=${encodeURIComponent(admin ? "CheckInn Admin" : "CheckInn")}&algorithm=SHA1&digits=6&period=30`;

/** "abcd efgh ijkl …": the secret in groups of four, for typing into an app by hand. */
export const groupedKey = (secretB32: string) => secretB32.match(/.{1,4}/g)!.join(" ");

// ---------- Backup codes: 8 one-time codes like "k7m2-x9qp" ----------

const BACKUP_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const normBackup = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function newBackupCodes() {
  const codes = Array.from({ length: 8 }, () => {
    const s = Array.from({ length: 8 }, () => BACKUP_ALPHABET[randomInt(BACKUP_ALPHABET.length)]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
  return { codes, hashes: codes.map((c) => hmac(`backup:${normBackup(c)}`)) };
}

// ---------- Authenticator on an account ----------

interface TotpRow {
  totp_secret: string | null;
  totp_last_step: string | null;
  backup_codes: string[] | null;
}
async function totpRow(kind: Kind, id: number) {
  const [row] = await query<TotpRow>(`SELECT totp_secret, totp_last_step, backup_codes FROM ${table(kind)} WHERE id = $1`, [id]);
  return row;
}

export async function hasAuthenticator(kind: Kind, id: number) {
  return Boolean((await totpRow(kind, id))?.totp_secret);
}

/** How many unused backup codes are left. */
export async function backupCodesLeft(kind: Kind, id: number) {
  return (await totpRow(kind, id))?.backup_codes?.length ?? 0;
}

/**
 * Checks an authenticator code, or a backup code (which is then used up). Wrong tries count towards TOTP_LIMIT.
 * Returns "ok", "wrong" or "locked".
 */
export async function checkSecondFactor(kind: Kind, id: number, input: string): Promise<"ok" | "wrong" | "locked"> {
  const key = accountKey(kind, id);
  const [{ n }] = await query<{ n: number }>(
    "SELECT count(*)::int AS n FROM attempts WHERE kind = 'totp' AND key = $1 AND created_at > now() - make_interval(mins => $2)",
    [key, TOTP_LIMIT.minutes],
  );
  if (n >= TOTP_LIMIT.tries) return "locked";
  const row = await totpRow(kind, id);
  if (!row?.totp_secret) return "wrong";
  const code = input.replace(/\s/g, "");
  if (/^\d{6}$/.test(code)) {
    const step = matchTotp(decrypt(row.totp_secret), code, Number(row.totp_last_step ?? -1));
    // Only one sign-in can use a given step: the update succeeds for the first, so two at once can't both pass.
    if (step !== null) {
      const won = await query(
        `UPDATE ${table(kind)} SET totp_last_step = $2 WHERE id = $1 AND (totp_last_step IS NULL OR totp_last_step < $2) RETURNING id`,
        [id, step],
      );
      if (won.length) return "ok";
    }
  } else if (normBackup(code).length === 8) {
    const h = hmac(`backup:${normBackup(code)}`);
    const used = await query(
      `UPDATE ${table(kind)} SET backup_codes = array_remove(backup_codes, $2) WHERE id = $1 AND $2 = ANY(backup_codes) RETURNING id`,
      [id, h],
    );
    if (used.length) return "ok";
  }
  await query("INSERT INTO attempts (kind, key) VALUES ('totp', $1)", [key]);
  return "wrong";
}

export async function enableAuthenticator(kind: Kind, id: number, secretB32: string, firstStep: number) {
  const { codes, hashes } = newBackupCodes();
  await query(`UPDATE ${table(kind)} SET totp_secret = $2, totp_last_step = $3, backup_codes = $4 WHERE id = $1`, [id, encrypt(secretB32), firstStep, hashes]);
  await query("DELETE FROM attempts WHERE kind = 'totp' AND key = $1", [accountKey(kind, id)]);
  return codes;
}

export async function disableAuthenticator(kind: Kind, id: number) {
  await query(`UPDATE ${table(kind)} SET totp_secret = NULL, totp_last_step = NULL, backup_codes = NULL WHERE id = $1`, [id]);
}

export async function newBackupCodesFor(kind: Kind, id: number) {
  const { codes, hashes } = newBackupCodes();
  await query(`UPDATE ${table(kind)} SET backup_codes = $2 WHERE id = $1`, [id, hashes]);
  return codes;
}

/** A secret being set up, kept in a cookie (encrypted) until the first code from the app proves it was scanned. */
export async function startSetup(kind: Kind) {
  const s = newTotpSecret();
  (await cookies()).set(setupCookie(kind).name, encrypt(`${kind}|${s}`), { ...cookieBase, path: setupCookie(kind).path, maxAge: 15 * 60 });
  return s;
}
export async function setupSecret(kind: Kind) {
  const raw = (await cookies()).get(setupCookie(kind).name)?.value;
  if (!raw) return null;
  try {
    const [k, s] = decrypt(raw).split("|");
    return k === kind ? s : null;
  } catch {
    return null;
  }
}
export async function clearSetup(kind: Kind) {
  (await cookies()).delete({ name: setupCookie(kind).name, path: setupCookie(kind).path });
}

// ---------- Emailed codes ----------

async function accountContact(kind: Kind, id: number) {
  const [row] = await query<{ name: string; email: string }>(`SELECT name, email FROM ${table(kind)} WHERE id = $1`, [id]);
  return row;
}

/** "u•••@gmail.com" */
export const maskEmail = (email: string) => {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(local.length - 1, 5)))}@${domain}`;
};

/** Makes and emails a new code (older ones stop working). "wait" while the last was sent under a minute ago. */
export async function sendEmailCode(kind: Kind, id: number): Promise<{ codeId: number; sent: boolean } | { wait: number } | { tooMany: true }> {
  const key = accountKey(kind, id);
  const [recent] = await query<{ n: number; secs: number | null }>(
    `SELECT count(*)::int AS n, extract(epoch FROM now() - max(created_at))::int AS secs FROM login_codes
     WHERE account = $1 AND created_at > now() - interval '1 hour'`,
    [key],
  );
  if (recent.secs !== null && recent.secs < CODE_LIMITS.resendSeconds) return { wait: CODE_LIMITS.resendSeconds - recent.secs };
  if (recent.n >= CODE_LIMITS.perHour) return { tooMany: true };
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await query("UPDATE login_codes SET used_at = now() WHERE account = $1 AND used_at IS NULL", [key]);
  await query("DELETE FROM login_codes WHERE created_at < now() - interval '1 day'");
  const [row] = await query<{ id: number }>("INSERT INTO login_codes (account, code_hash) VALUES ($1, $2) RETURNING id", [key, ""]);
  await query("UPDATE login_codes SET code_hash = $2 WHERE id = $1", [row.id, hmac(`email:${row.id}:${code}`)]);
  const who = await accountContact(kind, id);
  let sent = false;
  try {
    await sendLoginCode({ to: who.email, name: who.name, code, admin: kind === "admin", minutes: CODE_LIMITS.minutes, ...(await requestSummary()) });
    sent = true;
  } catch (e) {
    console.error("Sign-in code email failed:", e);
  }
  return { codeId: Number(row.id), sent };
}

/** Seconds until another code can be emailed (0 when one can be sent now). */
export async function resendWait(kind: Kind, id: number) {
  const [row] = await query<{ secs: number | null }>("SELECT extract(epoch FROM now() - max(created_at))::int AS secs FROM login_codes WHERE account = $1", [accountKey(kind, id)]);
  return row.secs === null ? 0 : Math.max(0, CODE_LIMITS.resendSeconds - row.secs);
}

/** "ok", "wrong" (tries left), "used" (too many tries, expired or replaced: ask for a new one). */
export async function checkEmailCode(kind: Kind, id: number, codeId: number, input: string): Promise<"ok" | "wrong" | "used"> {
  const code = input.replace(/\D/g, "");
  // Each try is counted first (and atomically), so parallel guesses can't get more than CODE_LIMITS.tries.
  const [row] = await query<{ code_hash: string; tries: number }>(
    `UPDATE login_codes SET tries = tries + 1
     WHERE id = $1 AND account = $2 AND used_at IS NULL AND tries < $3 AND created_at > now() - make_interval(mins => $4)
     RETURNING code_hash, tries`,
    [codeId, accountKey(kind, id), CODE_LIMITS.tries, CODE_LIMITS.minutes],
  );
  if (!row) return "used";
  if (code.length === 6 && same(row.code_hash, hmac(`email:${codeId}:${code}`))) {
    const done = await query("UPDATE login_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [codeId]);
    return done.length ? "ok" : "used";
  }
  return row.tries >= CODE_LIMITS.tries ? "used" : "wrong";
}

// ---------- Remembered devices (customers only) ----------

const trustName = (userId: number) => `checkinn_trust_${userId}`;

async function trustDevice(userId: number) {
  const token = await new SignJWT({ tu: userId, typ: "trust" }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${TRUST_DAYS}d`).sign(secret());
  (await cookies()).set(trustName(userId), token, { ...cookieBase, path: "/", maxAge: TRUST_DAYS * 86400 });
}

/** True when this browser verified a code for this account in the last 30 days, since its last "sign out everywhere". */
async function isTrusted(userId: number) {
  const token = (await cookies()).get(trustName(userId))?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.typ !== "trust" || payload.tu !== userId) return false;
    const [row] = await query<{ ok: boolean }>(
      "SELECT (sessions_valid_after IS NULL OR $2 >= floor(extract(epoch FROM sessions_valid_after)) - 5) AS ok FROM users WHERE id = $1",
      [userId, payload.iat ?? 0],
    );
    return Boolean(row?.ok);
  } catch {
    return false;
  }
}

// ---------- The pending step ----------

async function setPending(p: Pending) {
  const c = pendingCookie(p.kind);
  const token = await new SignJWT({ ...p, typ: `2fa-${p.kind}` }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${PENDING_MINUTES}m`).sign(secret());
  (await cookies()).set(c.name, token, { ...cookieBase, path: c.path, maxAge: PENDING_MINUTES * 60 });
}

export async function getPending(kind: Kind): Promise<Pending | null> {
  const token = (await cookies()).get(pendingCookie(kind).name)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.typ !== `2fa-${kind}` || payload.kind !== kind) return null;
    return payload as unknown as Pending;
  } catch {
    return null;
  }
}

export async function updatePending(p: Pending) {
  await setPending(p);
}

export async function clearPending(kind: Kind) {
  const c = pendingCookie(kind);
  (await cookies()).delete({ name: c.name, path: c.path });
}

export const verifyPath = (kind: Kind) => (kind === "admin" ? "/admin/verify" : "/verify");

/**
 * Called once the password (or Google) is right. Signs straight in when no code is needed, otherwise starts the
 * code step. Returns where to send the visitor next.
 */
export async function beginSignIn(a: { kind: Kind; id: number; method: string; welcome: WelcomeKind; next: string; quiet?: boolean }): Promise<string> {
  const base = { kind: a.kind, id: a.id, method: a.method, welcome: a.welcome, next: a.next, quiet: a.quiet };
  const totp = await hasAuthenticator(a.kind, a.id);
  if (a.kind === "user") {
    if (await isTrusted(a.id)) return finishSignIn({ ...base, stage: "totp" }, { remember: false });
    if (totp) {
      await setPending({ ...base, stage: "totp" });
      return verifyPath("user");
    }
    // Without email there's no way to send a code: sign in as before rather than lock everyone out.
    if (!emailEnabled()) return finishSignIn({ ...base, stage: "email" }, { remember: false });
  } else {
    if (totp) {
      await setPending({ ...base, stage: "totp" });
      return verifyPath("admin");
    }
    if (!emailEnabled()) {
      await startSetup("admin");
      await setPending({ ...base, stage: "setup" });
      return verifyPath("admin");
    }
  }
  const sent = await sendEmailCode(a.kind, a.id);
  await setPending({ ...base, stage: "email", ...("codeId" in sent ? { codeId: sent.codeId, sendFailed: !sent.sent } : { sendFailed: true }) });
  return verifyPath(a.kind);
}

/** The second step passed (or wasn't needed): make the real session. Returns where to go. */
export async function finishSignIn(p: Pending, { remember }: { remember: boolean }) {
  await clearPending(p.kind);
  const who = await accountContact(p.kind, p.id);
  if (p.kind === "admin") await createAdminSession(p.id);
  else {
    await createSession(p.id);
    if (remember) await trustDevice(p.id);
  }
  if (who) {
    await setWelcome(p.welcome, who.name);
    if (!p.quiet) {
      const where = await requestSummary();
      after(() => sendSignInAlert({ to: who.email, name: who.name, admin: p.kind === "admin", method: p.method, ...where }));
    }
  }
  return p.kind === "admin" ? "/admin" : p.next;
}

export { accountContact };
