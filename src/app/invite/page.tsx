"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/layout/brand";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";

export default function Page() {
  const j = useJournal();
  const router = useRouter();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      const hash = new URLSearchParams(location.hash.slice(1)).get("token");
      if (hash) { sessionStorage.setItem("tm-invite", hash); history.replaceState(null, "", "/invite"); }
      setToken(sessionStorage.getItem("tm-invite") || "");
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return <main className="auth-page"><section className="auth-card panel"><Brand subtitle={j.t.tagline} /><h1>{j.t.accept}</h1>
    {(!j.ready || !token) && !failed && <p role="status">{!j.ready ? j.t.loading : j.t.inviteFailed}</p>}
    {failed && <p role="alert" className="form-error">{j.t.inviteFailed}</p>}
    {token && j.ready && (!j.account ? <Button asChild><Link href="/auth?next=invite">{j.t.login}</Link></Button> :
      <Button disabled={busy} onClick={async () => {
        setBusy(true); setFailed(false);
        try { await j.accept(token); sessionStorage.removeItem("tm-invite"); router.replace("/"); }
        catch { setFailed(true); } finally { setBusy(false); }
      }}>{j.t.accept}</Button>)}
    <Button variant="ghost" asChild><Link href="/">{j.t.home}</Link></Button>
  </section></main>;
}