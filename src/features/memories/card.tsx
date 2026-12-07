"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CalendarDays, Camera, ChevronLeft, ChevronRight, Ellipsis, Flag, Heart, ImageIcon, Maximize2, MessageCircle, NotebookPen, Quote, Sparkles, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Avatar } from "@/features/children/avatar";
import { AudioPlayer } from "@/features/audio/player";
import { useMedia } from "@/features/media/use-media";
import { ageLabel } from "@/lib/localization";
import { childAge, localDate, type Attachment, type Memory } from "./model";
import { MemoryForm } from "./memory-form";
export const typeIcon = { funny_word: Quote, funny_sentence: MessageCircle, funny_story: NotebookPen, milestone: Flag, special_moment: Sparkles, other: Camera };
function Photo({ attachment, full = false, onOpen }: { attachment: Attachment; full?: boolean; onOpen?: () => void }) {
  const { repository, t } = useJournal();
  const [visible, setVisible] = useState(full);
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (full) return;
    const o = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { setVisible(true); o.disconnect(); } }, { rootMargin: "180px" });
    if (element.current) o.observe(element.current);
    return () => o.disconnect();
  }, [full]);
  const get = useCallback(() => repository?.media(attachment, full ? undefined : "preview") ?? Promise.resolve(""), [repository, attachment, full]);
  const { url, error } = useMedia(get, visible);
  // eslint-disable-next-line @next/next/no-img-element
  const img = url && <img src={url} alt={attachment.name} loading={full ? "eager" : "lazy"} />;
  const content = img || <span className="photo-placeholder" aria-label={error ? t.unavailable : t.loading}><ImageIcon size={23} /></span>;
  return <div ref={element} className={full ? "photo-full" : "memory-photo"}>{full ? content : <button type="button" aria-label={t.openPhoto} onClick={onOpen}>{content}{url && <span className="photo-expand" aria-hidden="true"><Maximize2 size={15} /></span>}</button>}</div>;
}
export function MemoryCard({ memory, detail = false, trash = false, onDeleted }: { memory: Memory; detail?: boolean; trash?: boolean; onDeleted?: () => void }) {
  const j = useJournal();
  const { t, repository } = j;
  const child = j.children.find(c => c.id === memory.childId);
  const Icon = typeIcon[memory.type];
  const age = ageLabel(childAge(child, memory.date), child, t);
  const date = memory.date ? localDate(memory.date, j.language, { day: "numeric", month: "short", year: "numeric" }) : t.dateUnknown;
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuId = useId();
  const menuAnchor = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState<"trash" | "delete" | null>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [favorite, setFavorite] = useState<{ memory: Memory; value: boolean } | null>(null);
  const starred = favorite?.memory === memory ? favorite.value : memory.favorite;
  const photos = memory.attachments.filter(a => a.type === "image");
  const audio = memory.attachments.find(a => a.type === "audio");
  const canEdit = j.family?.role !== "viewer";
  useEffect(() => {
    if (!menu) return;
    function dismissOutside(event: PointerEvent | FocusEvent) {
      if (event.target instanceof Node && !menuAnchor.current?.contains(event.target)) setMenu(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenu(false);
      menuTrigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [menu]);
  async function changeFavorite() {
    if (!repository || busy) return;
    setBusy(true); setFavorite({ memory, value: !starred });
    try { await repository.favorite(memory.id, !starred); j.refresh(); }
    catch { setFavorite(null); toast.error(t.saveError); }
    finally { setBusy(false); }
  }
  async function trashAction(action: "trash" | "restore" | "delete") {
    if (!repository || busy) return;
    setBusy(true);
    try { await repository.trash(memory.id, action); setConfirm(null); setMenu(false); j.refresh(); onDeleted?.(); toast.success(t.saved); }
    catch { toast.error(t.saveError); } finally { setBusy(false); }
  }
  return <article className={`memory-card panel accent-${memory.type} ${detail ? "memory-detail" : ""}`}>
    <div className="card-top"><span className="category-tag"><Icon size={15} />{t[memory.type]}</span><div className="card-actions">
      {!trash && <button type="button" className={`icon-button heart-button ${starred ? "starred" : ""}`} aria-label={starred ? t.unfavorite : t.favorite} aria-pressed={starred} disabled={busy} onClick={() => void changeFavorite()}><Heart size={20} fill={starred ? "currentColor" : "none"} /></button>}
      {!trash && canEdit && <div className="action-anchor" ref={menuAnchor}><button ref={menuTrigger} type="button" className="icon-button" aria-label={t.details} aria-expanded={menu} aria-controls={menu ? menuId : undefined} onClick={() => setMenu(!menu)}><Ellipsis size={22} /></button>
        {menu && <div id={menuId} className="action-menu"><Button variant="ghost" onClick={() => { menuTrigger.current?.focus(); setMenu(false); setEditing(true); }}><NotebookPen size={16} />{t.edit}</Button><Button variant="ghost" onClick={() => { menuTrigger.current?.focus(); setMenu(false); setConfirm("trash"); }}><Trash2 size={16} />{t.delete}</Button></div>}
      </div>}
    </div></div>
    <div className="card-body"><Icon className="card-watermark" size={61} strokeWidth={1.1} aria-hidden="true" />
      {detail ? <h1 dir="auto">{memory.content}</h1> : <h3 dir="auto">{trash ? memory.content : <Link href={`/memories/${memory.id}`}>{memory.content}</Link>}</h3>}
      {memory.correctWord && <p className="correct-word">{t.correct} <strong dir="auto">{memory.correctWord}</strong></p>}
      {memory.description && <p dir="auto" className={detail ? "description" : "description excerpt"}>{memory.description}</p>}
    </div>
    {!trash && audio && <AudioPlayer key={audio.id} attachment={audio} t={t} resolve={variant => repository?.media(audio, variant) ?? Promise.resolve("")} />}
    {!trash && photos.length > 0 && <div className={`photo-grid ${detail ? "photo-detail-grid" : ""}`}>{(detail ? photos : photos.slice(0, 1)).map((a, i) => <Photo key={a.id} attachment={a} onOpen={() => setPhoto(i)} />)}</div>}
    {detail && memory.tags.length > 0 && <div className="tags">{memory.tags.map(tag => <span key={tag} dir="auto">#{tag}</span>)}</div>}
    <footer className="card-foot"><span className="card-child"><Avatar child={child} /><span><b>{child?.name ?? t.child}</b>{age && <small>{age}</small>}</span></span><span className="card-date"><CalendarDays size={15} />{date}{memory.demo && memory.id !== "emily-word" && <span className="demo-entry">{t.demoEntry}</span>}</span></footer>
    {trash && canEdit && <div className="button-row"><Button variant="secondary" disabled={busy} onClick={() => void trashAction("restore")}><Undo2 size={16} />{t.restore}</Button><Button variant="ghost" disabled={busy} onClick={() => setConfirm("delete")}><Trash2 size={16} />{t.permanent}</Button></div>}
    {editing && <MemoryForm memory={memory} close={() => setEditing(false)} />}
    {confirm && <Modal title={confirm === "trash" ? t.confirmDelete : t.confirmPermanent} close={t.close} busy={busy} onClose={() => setConfirm(null)}><div className="button-row modal-actions"><Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>{t.cancel}</Button><Button variant="danger" disabled={busy} onClick={() => void trashAction(confirm)}>{confirm === "trash" ? t.delete : t.permanent}</Button></div></Modal>}
    {photo !== null && photos[photo] && <Modal title={photos[photo].name} close={t.close} onClose={() => setPhoto(null)} full className="photo-viewer"><Photo key={photos[photo].id} attachment={photos[photo]} full />
      {photos.length > 1 && <div className="button-row modal-actions">
        <Button variant="secondary" aria-label={t.previous} disabled={photo === 0} onClick={() => setPhoto(photo - 1)}>{j.language === "he" ? <ChevronRight /> : <ChevronLeft />}</Button>
        <Button variant="secondary" aria-label={t.next} disabled={photo === photos.length - 1} onClick={() => setPhoto(photo + 1)}>{j.language === "he" ? <ChevronLeft /> : <ChevronRight />}</Button>
      </div>}
    </Modal>}
  </article>;
}
