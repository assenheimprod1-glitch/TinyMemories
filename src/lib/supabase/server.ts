import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { supabaseKey, supabaseUrl } from "./config";

export async function serverClient() {
  const store = await cookies();
  return createServerClient<Database>(supabaseUrl,supabaseKey,{
    cookies: {
      getAll: () => store.getAll(),
      setAll: updates => {
        try { for (const { name,value,options } of updates) store.set(name,value,options); }
        catch { /* Cookie refresh for Server Components is handled by proxy.ts. */ }
      },
    },
  });
}