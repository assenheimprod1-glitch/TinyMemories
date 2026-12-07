import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import "@fontsource-variable/heebo";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./globals.css";
import { JournalProvider } from "@/components/layout/journal-context";
import { RegisterWorker } from "@/components/layout/register-worker";

const title = "Tiny Memories";
const description = "Little moments. Forever memories.";
const deploymentOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL?.trim() || deploymentOrigin),
  title,
  description,
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title },
  icons: {
    icon: { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    apple: { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
  openGraph: {
    type: "website",
    siteName: title,
    title,
    description,
    images: [{ url: "/share-logo.jpg", width: 1200, height: 630, alt: "Tiny Memories logo", type: "image/jpeg" }],
  },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f8f5ef" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = (await cookies()).get("tm-language")?.value === "en" ? "en" : "he";
  return <html lang={language} dir={language === "he" ? "rtl" : "ltr"}><body>
    <JournalProvider initialLanguage={language}>{children}<Toaster position="bottom-center" mobileOffset={{ bottom: "calc(88px + env(safe-area-inset-bottom))" }} /></JournalProvider>
    <RegisterWorker />
  </body></html>;
}
