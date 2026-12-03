"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/layout/brand";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";
import { appOrigin, configured, demoMode } from "@/lib/supabase/config";
import { browserClient } from "@/lib/supabase/client";

export function AuthScreen() {
  const { language, setLanguage, t, reload } = useJournal();
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmationError, setConfirmationError] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setConfirmationError(new URLSearchParams(location.search).get("error") === "confirmation"), 0);
    return () => clearTimeout(timer);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setConfirmationError(false);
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
    finally { setBusy(false); }
  }
  return <main className="auth-page">
    <section className="auth-card panel">
      <Brand subtitle={t.tagline} />
      <h1>{register ? t.register : t.login}</h1><p>{configured || demoMode ? t.authText : t.missingConfig}</p>
      {configured && <form onSubmit={submit} className="form-stack">
        {register && <label>{t.name}<input name="name" autoComplete="name" required maxLength={100} /></label>}
        <label>{t.email}<input dir="ltr" autoComplete="email" type="email" name="email" required /></label>
        <label>{t.password}<input dir="ltr" autoComplete={register ? "new-password" : "current-password"} type="password" name="password" minLength={8} required /></label>
        <Button disabled={busy}>{register ? t.register : t.login}</Button>
        <Button type="button" variant="ghost" onClick={() => { setRegister(!register); setMessage(""); }}>{register ? t.login : t.register}</Button>
      </form>}
      {demoMode && <Button onClick={async () => { sessionStorage.removeItem("tm-demo-signed-out"); await reload(); router.replace("/"); }}>{t.enterDemo}</Button>}
      {(message || confirmationError) && <p role="status">{message || t.authError}</p>}
      <Button variant="ghost" onClick={() => setLanguage(language === "he" ? "en" : "he")}>{language === "he" ? "English" : "עברית"}</Button>
    </section>
  </main>;
}
