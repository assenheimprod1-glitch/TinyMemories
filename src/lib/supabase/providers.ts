import "server-only";

import { configured, supabaseKey, supabaseUrl } from "./config";

export async function isGoogleEnabled(): Promise<boolean> {
  if (!configured) return false;

  try {
    const response = await fetch(new URL("/auth/v1/settings", supabaseUrl), {
      headers: { apikey: supabaseKey },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return false;

    const settings: { external?: { google?: boolean } } = await response.json();
    return settings?.external?.google === true;
  } catch {
    return false;
  }
}
