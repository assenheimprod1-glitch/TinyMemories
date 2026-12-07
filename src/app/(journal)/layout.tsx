import { JournalShell } from "@/components/layout/journal-shell";
import { isGoogleEnabled } from "@/lib/supabase/providers";

export default async function Layout({ children }: { children: React.ReactNode }) {
  return <JournalShell googleEnabled={await isGoogleEnabled()}>{children}</JournalShell>;
}
