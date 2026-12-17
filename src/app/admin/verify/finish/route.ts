import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { clearSetup, decrypt, finishSignIn, getPending, setupSecret } from "@/lib/twostep";

export const dynamic = "force-dynamic";

/**
 * After an admin turns the authenticator on and has seen the backup codes: signs them in. Only for the browser that
 * set it up: its setup cookie must hold the very secret that was just saved.
 */
export async function GET(req: Request) {
  const p = await getPending("admin");
  const s = await setupSecret("admin");
  let to = "/admin/login";
  if (p?.stage === "setup" && s) {
    const [row] = await query<{ totp_secret: string | null }>("SELECT totp_secret FROM admins WHERE id = $1", [p.id]);
    if (row?.totp_secret && decrypt(row.totp_secret) === s) {
      await clearSetup("admin");
      to = await finishSignIn(p, { remember: false });
    }
  }
  return NextResponse.redirect(new URL(to, req.url), 303);
}
