"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Archive, BookHeart, Download, Globe2, HardDrive, LogOut, Smartphone, Trash2, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { appOrigin } from "@/lib/supabase/config";
import type { Member } from "./repository";
import type { Language, Role } from "@/features/memories/model";
import { prepareArchive } from "@/features/export/archive";
import { FamilyWelcome } from "@/features/memories/feed";

function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="settings-card panel"><div className="settings-title">{icon}<h2>{title}</h2></div>{children}</section>;
}
export function SettingsPage() {
  const j = useJournal();
  const { t, repository, account, family } = j;
  const [members, setMembers] = useState<Member[]>([]);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [bytes, setBytes] = useState(0);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const owner = family?.role === "owner";
  useEffect(() => {
    if (!repository) return;
    let live = true;
    repository.stats("").then(stats => { if (live) setBytes(stats.bytes); }).catch(() => {});
    if (owner) repository.members().then(items => { if (live) setMembers(items); }).catch(() => {});
    return () => { live = false; };
  }, [repository, owner, j.version]);
  if (!repository && j.ready) return <FamilyWelcome />;
  async function task(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try { await fn(); toast.success(t.saved); } catch { toast.error(t.saveError); } finally { setBusy(""); }
  }
  async function exportData(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!family || !repository || exporting) return;
    const form = new FormData(e.currentTarget);
    const childId = String(form.get("child") || "");
    const year = String(form.get("year") || "");
    setExportError(false);
    if (!j.demo) {
      const url = new URL("/api/export", location.origin);
      url.search = new URLSearchParams({ family:family.id, child:childId, year }).toString();
      const anchor = document.createElement("a");
      anchor.href = url.toString(); anchor.download = "tiny-memories.zip"; anchor.click();
      return;
    }
    setExporting(true);
    try {
      const stream = await prepareArchive(repository,{childId,year,language:j.language});
      const file = await new Response(stream as ReadableStream<Uint8Array<ArrayBuffer>>).blob();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href=url; a.download="tiny-memories.zip"; a.click();
      setTimeout(() => URL.revokeObjectURL(url),1000);
    } catch { setExportError(true); } finally { setExporting(false); }
  }
  return <section><header className="page-heading"><div><h1>{t.settings}</h1><p>{t.settingsText}</p></div></header><div className="settings-grid">
    <Panel title={t.profile} icon={<UserRound size={23} />}>
      {account?.email && <p dir="ltr">{account.email}</p>}
      <form key={account?.name} className="form-stack" onSubmit={e => {
        e.preventDefault(); const name=String(new FormData(e.currentTarget).get("name")).trim();
        void task("profile",async () => { await repository?.profile(name,j.language); await j.reload(); });
      }}><label>{t.name}<input name="name" maxLength={100} defaultValue={account?.name} dir="auto" /></label><Button disabled={!!busy}>{t.save}</Button></form>
    </Panel>
    <Panel title={t.language} icon={<Globe2 size={23} />}>
      <div className="button-row">{(["he","en"] as const).map((value: Language) => <Button key={value} disabled={!!busy} variant={j.language===value ? "primary" : "secondary"} lang={value} aria-pressed={j.language===value}
        onClick={() => { if (j.language===value) return; const previous=j.language; j.setLanguage(value); void task("language",async () => {
          try { await repository?.profile(account?.name || "",value); } catch (error) { j.setLanguage(previous); throw error; }
        }); }}>{value==="he"?"עברית":"English"}</Button>)}</div>
    </Panel>
    <Panel title={t.family} icon={<Users size={23} />}>
      {j.demo && <p>{t.demoNote}</p>}
      {j.families.length>1 && <label>{t.family}<select value={family?.id} onChange={e => { j.switchFamily(e.target.value); setLink(""); setMembers([]); }}>{j.families.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
      {owner && <form key={family?.id+"-"+family?.name} className="form-stack" onSubmit={e => {
        e.preventDefault(); const name=String(new FormData(e.currentTarget).get("name")).trim();
        void task("family",async () => { await repository?.familyName(name); await j.reload(); });
      }}><label>{t.familyName}<input name="name" required maxLength={120} defaultValue={family?.name} dir="auto" /></label><Button disabled={!!busy}>{t.save}</Button></form>}
      {!owner && family && <p>{family.name} · {t[family.role]}</p>}
      {!j.demo && <details className="capture-details"><summary>{t.createFamily}</summary>
        <form className="form-stack" onSubmit={e => {
          e.preventDefault(); const form=e.currentTarget; const name=String(new FormData(form).get("name")).trim();
          if (name) void task("create",async () => { await j.create(name); setLink(""); setMembers([]); form.reset(); });
        }}><label>{t.familyName}<input name="name" required maxLength={120} dir="auto" /></label><Button disabled={!!busy}>{t.createFamily}</Button></form>
      </details>}
      <Button variant="secondary" asChild><Link href="/children"><Users size={17} />{t.manageChildren}</Link></Button>
      {owner && !j.demo && <><h3>{t.members}</h3><div className="members-list">{members.map(member => <div className="member-row" key={member.id}>
        <span dir="auto">{member.name}{member.self ? ` (${t.me})` : ""}</span>
        {member.self ? <small>{t[member.role]}</small> : <><select aria-label={`${t.role} ${member.name}`} value={member.role} disabled={!!busy} onChange={e => {
          const role=e.target.value as Role;
          void task("member",async () => { await repository?.membership(member.id,role); j.refresh(); });
        }}>{(["owner","editor","viewer"] as const).map(role => <option key={role} value={role}>{t[role]}</option>)}</select>
        <button className="icon-button" aria-label={`${t.delete} ${member.name}`} onClick={() => setRemoving(member)}><Trash2 size={17} /></button></>}
      </div>)}</div></>}
    </Panel>
    {owner && !j.demo && <Panel title={t.invite} icon={<BookHeart size={23} />}>
      <form key={family?.id} className="form-stack" onSubmit={e => {
        e.preventDefault(); const values=new FormData(e.currentTarget);
        void task("invite",async () => {
          const token=await repository?.invite(String(values.get("email")),values.get("role")==="editor"?"editor":"viewer");
          if (token) setLink(`${appOrigin(location.origin)}/invite#token=${token}`);
        });
      }}><label>{t.email}<input type="email" name="email" maxLength={254} required dir="ltr" /></label>
      <label>{t.role}<select name="role"><option value="viewer">{t.viewer}</option><option value="editor">{t.editor}</option></select></label>
      <Button disabled={!!busy}>{t.makeLink}</Button></form>
      {link && <><output dir="ltr" className="invite-output" aria-label={t.inviteLink}>{link}</output><Button variant="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(link); toast.success(t.copied); } catch { toast.error(t.saveError); }
      }}>{t.copy}</Button></>}
    </Panel>}
    {owner && <Panel title={t.export} icon={<Download size={23} />}><p>{t.exportText}</p>
      <form className="form-stack" onSubmit={exportData}>
        <div className="form-grid"><label>{t.child}<select name="child"><option value="">{t.allChildren}</option>{j.children.map(child => <option value={child.id} key={child.id}>{child.name}</option>)}</select></label>
          <label>{t.year}<input name="year" type="number" min="1900" max="2199" placeholder={t.allYears} /></label></div>
        <Button disabled={exporting}><Download size={17} />{exporting ? t.loading : t.download}</Button>
      </form>{exportError && <p className="form-error" role="alert">{t.exportFailed}</p>}
    </Panel>}
    <Panel title={t.storage} icon={<HardDrive size={23} />}><p dir="auto">{new Intl.NumberFormat(j.language,{style:"unit",unit:bytes>=1024*1024?"megabyte":"kilobyte",maximumFractionDigits:2}).format(bytes/(bytes>=1024*1024?1024*1024:1024))}</p>
      {family?.role!=="viewer" && <Button variant="secondary" asChild><Link href="/trash"><Trash2 size={17} />{t.trash}</Link></Button>}
    </Panel>
    <Panel title={t.backup} icon={<Archive size={23} />}><p>{t.backupText}</p></Panel>
    <Panel title={t.install} icon={<Smartphone size={23} />}><p>{t.installText}</p></Panel>
    <Panel title={t.account} icon={<LogOut size={23} />}><Button variant="secondary" onClick={() => void j.logout()}>{t.logout}</Button></Panel>
  </div>
  {removing && <Modal title={t.removeMember} close={t.close} onClose={() => setRemoving(null)} busy={!!busy}>
    <p>{removing.name}</p><div className="button-row modal-actions"><Button variant="secondary" disabled={!!busy} onClick={() => setRemoving(null)}>{t.cancel}</Button><Button variant="danger" disabled={!!busy} onClick={() => void task("remove",async () => { await repository?.membership(removing.id); setRemoving(null); j.refresh(); })}>{t.delete}</Button></div>
  </Modal>}</section>;
}
