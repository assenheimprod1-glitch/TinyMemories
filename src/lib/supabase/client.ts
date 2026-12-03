import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { supabaseKey, supabaseUrl } from "./config";
export function browserClient() { return createBrowserClient<Database>(supabaseUrl, supabaseKey); }
export type Client = ReturnType<typeof browserClient>;
