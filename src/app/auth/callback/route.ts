import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase/server";
import { configured, appOrigin } from "@/lib/supabase/config";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const base = appOrigin(origin);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  if (configured && (code || tokenHash)) {
    const client = await serverClient();
    const { error } = tokenHash ? await client.auth.verifyOtp({ type:"email", token_hash:tokenHash }) : await client.auth.exchangeCodeForSession(code || "");
    if (!error) return NextResponse.redirect(new URL("/auth/complete",base));
  }
  return NextResponse.redirect(new URL("/auth?error=confirmation",base));
}