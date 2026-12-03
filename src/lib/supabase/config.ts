export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
export const configured = Boolean(supabaseUrl && supabaseKey);
export const demoMode = process.env.NODE_ENV === "development" && !supabaseUrl && !supabaseKey;
export function appOrigin(fallback: string) {
  return new URL(process.env.NEXT_PUBLIC_APP_URL || fallback).origin;
}
