import { NextResponse, type NextRequest } from "next/server";
import { getHostedCheckoutUrl } from "@proofable/sdk";
import { siteUrl } from "@/lib/env";

/** Sends the person to Proofable Hosted Verify in login mode. */
export async function GET(req: NextRequest) {
  const origin = siteUrl();
  const url = getHostedCheckoutUrl({
    intent: "login",
    returnUrl: `${origin}/auth/callback`,
    origin,
    ...(process.env.PROOFABLE_VERIFY_URL ? { baseUrl: process.env.PROOFABLE_VERIFY_URL } : {}),
  });
  void req;
  return NextResponse.redirect(url, { status: 302 });
}
