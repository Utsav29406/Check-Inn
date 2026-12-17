import { NextResponse } from "next/server";
import { finishSignIn, getPending } from "@/lib/twostep";

export const dynamic = "force-dynamic";

/** After the right code and the "You're in" screen: signs the customer in and sends them on to where they were going. */
export async function GET(req: Request) {
  const p = await getPending("user");
  const to = p?.stage === "passed" ? await finishSignIn(p, { remember: true }) : "/login";
  return NextResponse.redirect(new URL(to, req.url), 303);
}
