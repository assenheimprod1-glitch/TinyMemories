"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { configured, demoMode } from "@/lib/supabase/config";
import { browserClient } from "@/lib/supabase/client";
import { messages } from "@/lib/localization";
import type { Child, Language } from "@/features/memories/model";
import type { Account, Family, Repository } from "@/features/families/repository";
import { clearDemo, demoRepository } from "@/features/families/demo-repository";
import { acceptInvitation, createFamily, loadAccount, supabaseRepository } from "@/features/families/supabase-repository";

export interface JournalState {
  language: Language;
  setLanguage: (language: Language) => void;
  t: typeof messages.en;
  demo: boolean;
  ready: boolean;
  error: boolean;
  account: Account | null;
  family?: Family;
  families: Family[];
  switchFamily: (id: string) => void;
  repository?: Repository;
  children: Child[];
  childId: string;
  setChildId: (id: string) => void;
  version: number;
  refresh: () => void;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
  create: (name: string) => Promise<void>;
  accept: (token: string) => Promise<void>;
}
const JournalContext = createContext<JournalState | null>(null);

export function JournalProvider({ initialLanguage, children: content }: { initialLanguage: Language; children: ReactNode }) {
  const router = useRouter();
  const [language, setLanguageState] = useState(initialLanguage);
  const [account, setAccount] = useState<Account | null>(null);
  const [isDemo, setIsDemo] = useState(demoMode);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [familyId, setFamilyId] = useState("");
  const [childId, setChildId] = useState("");
  const [version, setVersion] = useState(0);
  const [children, setChildren] = useState<Child[]>([]);
  const [demoFamily, setDemoFamily] = useState("demo");
  const [demoName, setDemoName] = useState("");
  const client = useMemo(() => configured ? browserClient() : undefined, []);
  const t = messages[language];
  const demoAccount = useMemo<Account>(() => ({ id: "demo", email: "", name: demoName, families: [{ id: "demo", name: demoFamily === "demo" ? t.demo : demoFamily, role: "owner" }] }), [demoFamily, demoName, t.demo]);
  const current = isDemo ? demoAccount : account;
  const families = current?.families ?? [];
  const family = families.find(item => item.id === familyId) ?? families[0];
  const workspaceId = family?.id;
  const accountId = account?.id;
  const repository = useMemo(() => isDemo ? demoRepository(language) : client && workspaceId && accountId ? supabaseRepository(client, workspaceId, accountId) : undefined, [isDemo, language, client, workspaceId, accountId]);
  const refresh = useCallback(() => setVersion(value => value + 1), []);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "he" ? "rtl" : "ltr";
    document.cookie = `tm-language=${next}; Path=/; SameSite=Lax; Max-Age=31536000`;
  }, []);
  const reload = useCallback(async () => {
    try {
      setError(false);
      if (demoMode) {
        setIsDemo(sessionStorage.getItem("tm-demo-signed-out") !== "yes");
        setDemoFamily(localStorage.getItem("tm-demo-family") || "demo");
        setDemoName(localStorage.getItem("tm-demo-name") || "");
      } else if (client) {
        const loaded = await loadAccount(client);
        setAccount(loaded);
        if (loaded?.language) setLanguage(loaded.language);
      }
    } catch { setError(true); }
    finally { setReady(true); }
  }, [client, setLanguage]);

  useEffect(() => {
    const timer = window.setTimeout(() => { setFamilyId(localStorage.getItem("tm-family") || ""); void reload(); }, 0);
    const subscription = client?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { setAccount(null); setChildren([]); setChildId(""); router.replace("/auth"); }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") window.setTimeout(() => void reload(), 0);
    });
    return () => { window.clearTimeout(timer); subscription?.data.subscription.unsubscribe(); };
  }, [client, reload, router]);

  useEffect(() => {
    if (!repository) return;
    let live = true;
    repository.children().then(items => {
      if (live) { setChildren(items); setChildId(selected => items.some(child => child.id === selected) ? selected : ""); }
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [repository, version]);

  function switchFamily(id: string) {
    setChildren([]);
    setChildId("");
    setFamilyId(id);
    localStorage.setItem("tm-family", id);
  }
  async function logout() {
    try {
      if (isDemo) {
        await clearDemo();
        localStorage.removeItem("tm-demo-name");
        localStorage.removeItem("tm-demo-family");
        sessionStorage.setItem("tm-demo-signed-out", "yes");
        setIsDemo(false);
      } else if (client) {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
      }
      setAccount(null);
      setChildren([]);
      setChildId("");
      localStorage.removeItem("tm-family");
      window.location.replace("/auth");
    } catch { toast.error(t.saveError); }
  }
  async function create(name: string) {
    if (!client) return;
    const id = await createFamily(client, name);
    await reload();
    switchFamily(id);
  }
  async function accept(token: string) {
    if (!client) return;
    const id = await acceptInvitation(client, token);
    await reload();
    switchFamily(id);
  }
  return <JournalContext.Provider value={{ language, setLanguage, t, demo: isDemo, ready, error, account: current, family, families, switchFamily, repository, children, childId, setChildId, version, refresh, reload, logout, create, accept }}>{content}</JournalContext.Provider>;
}
export function useJournal() {
  const state = useContext(JournalContext);
  if (!state) throw new Error("Journal provider missing");
  return state;
}
