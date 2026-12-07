"use client";

import { BookOpen, CalendarDays, ChevronDown, Globe2, Heart, House, Plus, Settings, UserRound, Users, LockKeyhole, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Brand } from "./brand";
import { useJournal } from "./journal-context";
import { MemoryForm } from "@/features/memories/memory-form";
import { Avatar } from "@/features/children/avatar";
import { AuthScreen } from "@/features/authentication/auth-screen";

export function JournalShell({ children, googleEnabled }: { children: ReactNode; googleEnabled: boolean }) {
  const j = useJournal();
  const path = usePathname();
  const [adding, setAdding] = useState(false);
  const t = j.t;
  useEffect(() => {
    function openMemory() { setAdding(true); }
    function pointerInput() { document.documentElement.dataset.journalInput = "pointer"; }
    function keyboardInput() { delete document.documentElement.dataset.journalInput; }
    window.addEventListener("tm:add", openMemory);
    document.addEventListener("pointerdown", pointerInput, { passive: true });
    document.addEventListener("keydown", keyboardInput);
    return () => {
      window.removeEventListener("tm:add", openMemory);
      document.removeEventListener("pointerdown", pointerInput);
      document.removeEventListener("keydown", keyboardInput);
      keyboardInput();
    };
  }, []);
  if (!j.demo && j.ready && !j.account) return <AuthScreen googleEnabled={googleEnabled} />;
  if (!j.ready) return <main className="boot" aria-busy="true"><Brand /><div className="skeleton" /></main>;

  const nav = [
    { href: "/", label: t.home, Icon: House },
    { href: "/timeline", label: t.timeline, Icon: CalendarDays },
    { href: "/favorites", label: t.favorites, Icon: Heart },
    { href: "/children", label: t.children, Icon: Users },
    { href: "/settings", label: t.settings, Icon: Settings },
  ];
  const canEdit = j.family && j.family.role !== "viewer";
  const child = j.children.find(c => c.id === j.childId) || j.children[0];
  const navLinks = nav.map(({ href, label, Icon }) => <Link key={href} href={href} className={path === href ? "nav-link active" : "nav-link"} aria-current={path === href ? "page" : undefined}>
    <Icon size={19} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
  </Link>);
  return <div className="app-shell">
    <a href="#journal-main" className="skip-link">{t.yourMemories}</a>
    <aside className="sidebar">
      <Link href="/" className="brand-link"><Brand subtitle={t.journal} /></Link>
      {j.family && <div className="child-select">
        <Avatar child={child} />
        <div><b>{j.childId ? child?.name : j.family.name}</b><span>{j.childId ? j.family.name : t.allChildren}</span></div>
        <ChevronDown size={16} aria-hidden="true" />
        <select aria-label={t.child} value={j.childId} onChange={e => j.setChildId(e.target.value)}><option value="">{t.allChildren}</option>{j.children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>}
      <nav aria-label={t.journal}>{navLinks}</nav>
      {canEdit && <Button className="side-add" onClick={() => setAdding(true)}><Plus size={19} />{t.add}</Button>}
      <div className="sidebar-foot"><span className="footer-icon">{j.demo ? <Sparkles size={15} /> : <LockKeyhole size={15} />}</span><span>{j.demo ? t.demo : t.access}</span></div>
    </aside>
    <div className="app-main">
      <header className="topbar"><Link href="/" className="mobile-brand"><Brand /></Link><div className="topbar-label"><BookOpen size={17} />{t.journal}</div>
        <div className="topbar-actions">
          <Link href="/settings" className="language-link" aria-label={t.language}><Globe2 size={15} aria-hidden="true" />{j.language === "he" ? "עברית" : "English"}</Link>
          <Link href="/settings" className="profile-link" aria-label={t.profile}>{j.account?.name?.trim().slice(0, 1) || <UserRound size={17} />}</Link>
        </div>
      </header>
      <main id="journal-main" className="main-content">{children}</main>
      <nav className="mobile-nav" aria-label={t.journal}>
        {navLinks[0]}{navLinks[1]}
        {canEdit && <button type="button" onClick={() => setAdding(true)} className="mobile-add" aria-label={t.add}><Plus size={27} /></button>}
        {navLinks[2]}{navLinks[4]}
      </nav>
    </div>
    {adding && (j.children.length ? <MemoryForm key={j.family?.id} close={() => setAdding(false)} /> : <div className="first-child" role="status"><span>{t.addChildFirst}</span><Button asChild><Link href="/children" onClick={() => setAdding(false)}>{t.addChild}</Link></Button><Button variant="ghost" onClick={() => setAdding(false)}>{t.close}</Button></div>)}
  </div>;
}
export function openMemoryForm() { window.dispatchEvent(new Event("tm:add")); }
