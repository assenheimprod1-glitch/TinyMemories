import { serverClient } from "@/lib/supabase/server";
import { configured } from "@/lib/supabase/config";

function redirectTo(path: string) {
  return new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const failed = tokenHash ? "/auth?error=confirmation" : "/auth?error=oauth";
  if (!configured || (!code && !tokenHash) || searchParams.has("error") || searchParams.has("error_code")) return redirectTo(failed);

  try {
    const { auth } = await serverClient();
    const { error } = tokenHash
      ? await auth.verifyOtp({ type: "email", token_hash: tokenHash })
      : await auth.exchangeCodeForSession(code || "");
    return redirectTo(error ? failed : "/auth/complete");
  } catch {
    return redirectTo(failed);
  }
}
