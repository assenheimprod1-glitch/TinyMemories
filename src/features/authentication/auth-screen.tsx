"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/layout/brand";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";
import { appOrigin, configured, demoMode, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { browserClient } from "@/lib/supabase/client";

export function AuthScreen() {
  const { language, setLanguage, t, reload } = useJournal();
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [callbackError, setCallbackError] = useState<"confirmation" | "oauth" | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const error = new URLSearchParams(location.search).get("error");
      setCallbackError(error === "confirmation" || error === "oauth" ? error : null);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    async function checkProviders() {
      try {
        const response = await fetch(new URL("/auth/v1/settings", supabaseUrl), {
          headers: { apikey: supabaseKey }, signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) return;
        const settings: { external?: { google?: boolean } } = await response.json();
        if (!controller.signal.aborted) setGoogleEnabled(settings?.external?.google === true);
      } catch { /* Email sign-in remains available if the provider check fails. */ }
    }
    void checkProviders();
    return () => controller.abort();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy("email");
    setMessage("");
    setCallbackError(null);
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    const client = browserClient();
    try {
      const result = register
        ? await client.auth.signUp({ email, password, options: { data: { display_name: String(data.get("name")), preferred_language: language }, emailRedirectTo: `${appOrigin(location.origin)}/auth/callback` } })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (!result.data.session) { setMessage(t.authConfirm); return; }
      await reload();
      const invited = new URLSearchParams(location.search).get("next") === "invite" || sessionStorage.getItem("tm-invite");
      router.replace(invited ? "/invite" : "/");
    } catch { setMessage(t.authError); }
    finally { setBusy(null); }
  }
  async function signInWithGoogle() {
    if (!googleEnabled || busy) return;
    setBusy("google");
    setMessage("");
    setCallbackError(null);
    try {
      const { error } = await browserClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: new URL("/auth/callback", location.origin).href },
      });
      if (error) throw error;
    } catch {
      setMessage(t.googleError);
    } finally { setBusy(null); }
  }
  const status = message || (callbackError === "oauth" ? t.authCallbackError : callbackError === "confirmation" ? t.authError : "");
  return <main className="auth-page auth-entry">
    <div className="auth-art" aria-hidden="true" />
    <section className="auth-card panel">
      <Brand subtitle={t.tagline} />
      <h1>{register ? t.register : t.login}</h1><p>{configured || demoMode ? t.authText : t.missingConfig}</p>
      {googleEnabled && <>
        <Button type="button" variant="secondary" className="google-button" disabled={busy !== null} aria-busy={busy === "google"} onClick={() => void signInWithGoogle()}>
          <Image src="/google-g.png" width={20} height={20} alt="" />{t.continueWithGoogle}
        </Button>
        <div className="auth-divider">{t.orUseEmail}</div>
      </>}
      {configured && <form onSubmit={submit} className="form-stack">
        {register && <label>{t.name}<input name="name" autoComplete="name" required maxLength={100} /></label>}
        <label>{t.email}<input dir="ltr" autoComplete="email" type="email" name="email" required /></label>
        <label>{t.password}<input dir="ltr" autoComplete={register ? "new-password" : "current-password"} type="password" name="password" minLength={8} required /></label>
        <Button disabled={busy !== null} aria-busy={busy === "email"}>{register ? t.register : t.login}</Button>
        <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => { setRegister(!register); setMessage(""); setCallbackError(null); }}>{register ? t.login : t.register}</Button>
      </form>}
      {demoMode && <Button onClick={async () => { sessionStorage.removeItem("tm-demo-signed-out"); await reload(); router.replace("/"); }}>{t.enterDemo}</Button>}
      {status && <p role="status">{status}</p>}
      <Button variant="ghost" onClick={() => setLanguage(language === "he" ? "en" : "he")}>{language === "he" ? "English" : "עברית"}</Button>
    </section>
  </main>;
}
