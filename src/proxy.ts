import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configured, supabaseUrl, supabaseKey } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  if (!configured) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, { cookies: {
    getAll: () => request.cookies.getAll(),
    setAll: cookies => {
      for (const {name,value} of cookies) request.cookies.set(name,value);
      response = NextResponse.next({ request });
      for (const {name,value,options} of cookies) response.cookies.set(name,value,options);
    },
  } });
  await supabase.auth.getClaims();
  response.headers.set("Cache-Control","private, no-store");
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:svg|png|webp|ico|wav|jpg)$).*)"] };
