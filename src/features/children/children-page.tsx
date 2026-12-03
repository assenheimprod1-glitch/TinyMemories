"use client";
import { useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { FamilyWelcome } from "@/features/memories/feed";
import { childAge, localDate, today, type Child } from "@/features/memories/model";
import { imageMimes, supportedFile } from "@/features/media/files";
import { ageLabel } from "@/lib/localization";
import { Avatar } from "./avatar";

export function ChildrenPage() {
  const j = useJournal();
  const { t, repository } = j;
  const [edit, setEdit] = useState<Child | "new" | null>(null);
  const [removing, setRemoving] = useState<Child | null>(null);
  const [busy, setBusy] = useState(false);
  if (!repository && j.ready) return <FamilyWelcome />;
  const manage = j.family?.role !== "viewer";
  return <section><header className="page-heading"><div><h1>{t.children}</h1><p>{t.childrenText}</p></div>
    {manage && <Button onClick={() => setEdit("new")}><Plus size={19} />{t.addChild}</Button>}</header>
    {!j.children.length && <div className="empty-state panel"><Users size={27} /><p>{t.addChildFirst}</p></div>}
    <div className="children-grid">{j.children.map(child => <article key={child.id} className="child-card panel">
      <div className="child-heading"><Avatar child={child} large /><div><h2 dir="auto">{child.name}</h2>{child.nickname && <p dir="auto">{child.nickname}</p>}</div></div>
      <p>{ageLabel(childAge(child, today()), child, t)}{child.birthDate && <span> · {localDate(child.birthDate, j.language, { dateStyle: "medium" })}</span>}</p>
      {manage && <div className="button-row"><Button variant="secondary" onClick={() => setEdit(child)}><Pencil size={16} />{t.edit}</Button><Button variant="ghost" onClick={() => setRemoving(child)}><Trash2 size={16} />{t.delete}</Button></div>}
    </article>)}</div>
    {edit && <ChildForm child={edit === "new" ? undefined : edit} close={() => setEdit(null)} />}
    {removing && <Modal title={t.confirmChild} close={t.close} busy={busy} onClose={() => setRemoving(null)}><p dir="auto">{removing.name}</p><div className="button-row modal-actions">
      <Button variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>{t.cancel}</Button>
      <Button variant="danger" disabled={busy} onClick={async () => {
        if (!repository || busy) return;
        setBusy(true);
        try { await repository.deleteChild(removing.id); setRemoving(null); j.refresh(); toast.success(t.saved); }
        catch { toast.error(t.saveError); } finally { setBusy(false); }
      }}>{t.permanent}</Button>
    </div></Modal>}
  </section>;
}
function ChildForm({ child, close }: { child?: Child; close: () => void }) {
  const j = useJournal();
  const { t, repository } = j;
  const id = useRef(child?.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!repository || busy) return;
    const form = new FormData(e.currentTarget);
    const avatar = form.get("avatar");
    const file = avatar instanceof File && avatar.size > 0 ? avatar : undefined;
    if (file && !supportedFile(file, "image")) { setError(t.mediaError); return; }
    const name = String(form.get("name")).trim();
    const birthDate = String(form.get("birth"));
    if (!name || (!birthDate && child?.approximateAge === undefined) || birthDate > today()) { setError(t.invalid); return; }
    setBusy(true); setError("");
    id.current ??= crypto.randomUUID();
    try {
      await repository.saveChild({ id: id.current, name, birthDate, nickname: String(form.get("nickname")).trim(), color: String(form.get("color")), avatarPath: child?.avatarPath, approximateAge: birthDate ? undefined : child?.approximateAge }, file);
      j.refresh(); toast.success(t.saved); close();
    } catch { setError(t.saveError); } finally { setBusy(false); }
  }
  return <Modal title={child ? t.editChild : t.addChild} close={t.close} onClose={close} busy={busy}><form onSubmit={save} className="form-stack">
    <div className="form-grid"><label>{t.name}<input name="name" defaultValue={child?.name} dir="auto" required maxLength={100} /></label>
      <label>{t.nickname}<input name="nickname" defaultValue={child?.nickname} dir="auto" maxLength={100} /></label>
      <label>{t.birth}<input name="birth" type="date" min="1900-01-01" max={today()} defaultValue={child?.birthDate} required={child?.approximateAge === undefined} /></label>
      <label>{t.color}<input name="color" type="color" defaultValue={child?.color ?? "#d3a18d"} /></label></div>
    <label>{t.avatar}<input type="file" name="avatar" accept={imageMimes.join(",")} /></label>
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="button-row form-actions"><Button type="button" variant="secondary" disabled={busy} onClick={close}>{t.cancel}</Button><Button disabled={busy}>{busy ? t.loading : t.save}</Button></div>
  </form></Modal>;
}