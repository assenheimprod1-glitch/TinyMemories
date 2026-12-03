import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import "@fontsource-variable/heebo";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./globals.css";
import { JournalProvider } from "@/components/layout/journal-context";
import { RegisterWorker } from "@/components/layout/register-worker";

export const metadata: Metadata = { title: "Tiny Memories", description: "Little moments. Forever memories.", robots: { index: false, follow: false }, appleWebApp: { capable: true, title: "Tiny Memories" }, icons: { icon: "/icon-192.png", apple: "/icon-192.png" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fbf8f3" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = (await cookies()).get("tm-language")?.value === "en" ? "en" : "he";
  return <html lang={language} dir={language === "he" ? "rtl" : "ltr"}><body>
    <JournalProvider initialLanguage={language}>{children}<Toaster position="bottom-center" mobileOffset={{ bottom: "calc(72px + env(safe-area-inset-bottom))" }} /></JournalProvider>
    <RegisterWorker />
  </body></html>;
}
