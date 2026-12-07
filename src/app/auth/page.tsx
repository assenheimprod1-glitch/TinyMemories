import { AuthScreen } from "@/features/authentication/auth-screen";
import { isGoogleEnabled } from "@/lib/supabase/providers";

export default async function Page() {
  return <AuthScreen googleEnabled={await isGoogleEnabled()} />;
}
