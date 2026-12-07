"use client";
import { useCallback, useRef, useState } from "react";
import { z } from "zod";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, ChevronDown, ImagePlus, Paperclip, Star, X } from "lucide-react";
import { toast } from "sonner";
import { useJournal } from "@/components/layout/journal-context";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Recorder } from "@/features/audio/record";
import { AudioPlayer } from "@/features/audio/player";
import { imageMimes, audioMimes, prepareFile } from "@/features/media/files";
import { useMedia } from "@/features/media/use-media";
import { memoryTypes, today, type Attachment, type Memory } from "./model";

const schema = z.object({
  childId: z.string().min(1), type: z.enum(memoryTypes), content: z.string().refine(value => !!value.trim() && value.length <= 12000),
  correctWord: z.string().max(300), description: z.string().max(24000), date: z.string().refine(value => !value || z.iso.date().safeParse(value).success),
  tags: z.string().max(600), favorite: z.boolean(),
});
type Fields = z.infer<typeof schema>;
function PhotoPreview({ item, get, remove, label }: { item: Attachment; get: (a: Attachment) => Promise<string>; remove: () => void; label: string }) {
  const load = useCallback(() => get(item), [item, get]);
  const { url } = useMedia(load, true);
  return <div className="photo-preview">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {url && <img src={url} alt={item.name} />}
    <button type="button" className="icon-button" aria-label={`${label} ${item.name}`} onClick={remove}><X size={16} /></button>
  </div>;
}
export function MemoryForm({ memory, close }: { memory?: Memory; close: () => void }) {
  const j = useJournal();
  const { t, repository } = j;
  const id = useRef(memory?.id);
  const submitting = useRef(false);
  const [files, setFiles] = useState(memory?.attachments ?? []);
  const filesInput = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [upload, setUpload] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [fileError, setFileError] = useState("");
  const { register, handleSubmit, control, setError, formState: { errors } } = useForm<Fields>({ resolver: zodResolver(schema), defaultValues: {
    childId: memory?.childId ?? (j.childId || j.children[0]?.id || ""), type: memory?.type ?? "funny_word", content: memory?.content ?? "",
    correctWord: memory?.correctWord ?? "", description: memory?.description ?? "", date: memory?.date ?? today(), tags: memory?.tags.join(", ") ?? "", favorite: memory?.favorite ?? false,
  } });
  const type = useWatch({ control, name: "type" });
  const disabled = recording || preparing || upload !== null;
  const audio = files.find(f => f.type === "audio");
  const photos = files.filter(f => f.type === "image");
  const resolve = useCallback((item: Attachment) => repository?.media(item, "preview") ?? Promise.resolve(""), [repository]);
  function setAudio(a: Attachment) { setFiles(current => [...current.filter(f => f.type !== "audio"), a]); }
  function remove(id: string) { setFiles(current => current.filter(f => f.id !== id)); }
  async function select(input: HTMLInputElement, type: "audio" | "image") {
    const selected = Array.from(input.files ?? []);
    input.value = "";
    if (!selected.length) return;
    setPreparing(true); setFileError("");
    try {
      if (type === "image" && photos.length + selected.length > 20) throw new Error("Too many files");
      const prepared = await Promise.all(selected.map(file => prepareFile(file, type)));
      if (type === "audio") setAudio(prepared[0]); else setFiles(current => [...current, ...prepared]);
    } catch { setFileError(t.mediaError); } finally { setPreparing(false); }
  }
  async function save(fields: Fields) {
    if (!repository || submitting.current || disabled) return;
    const childId = memory?.childId ?? fields.childId;
    const child = j.children.find(c => c.id === childId);
    if (child?.birthDate && fields.date && fields.date < child.birthDate) { setError("date", { message: t.invalid }); return; }
    submitting.current = true; setUpload(0); setUploadError("");
    id.current ??= crypto.randomUUID();
    try {
      await repository.saveMemory({ id: id.current, childId, type: fields.type, content: fields.content, correctWord: fields.type === "funny_word" ? fields.correctWord : "",
        description: fields.description, date: fields.date, createdAt: memory?.createdAt || new Date().toISOString(), tags: [...new Set(fields.tags.split(",").map(tag => tag.trim()).filter(Boolean))],
        favorite: fields.favorite, attachments: files }, memory, setUpload);
      j.refresh(); toast.success(t.saved); close();
    } catch { setUploadError(t.saveError); } finally { setUpload(null); submitting.current = false; }
  }
  return <Modal title={memory ? t.edit : t.add} close={t.close} busy={disabled} onClose={close} full className="capture-sheet"><form className="form-stack capture-form" onSubmit={event => void handleSubmit(save)(event)} noValidate>
    <div className="form-stack capture-fields">
      <div className="form-grid"><label>{t.child}{memory ? <><input readOnly value={j.children.find(c => c.id === memory.childId)?.name || ""} /><input type="hidden" {...register("childId")} /></> : <select {...register("childId")}>{j.children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</label>
        <label>{t.type}<select {...register("type")}>{memoryTypes.map(x => <option key={x} value={x}>{t[x]}</option>)}</select></label></div>
      <label className="capture-content">{t.content}<textarea dir="auto" {...register("content")} placeholder={t.contentHint} rows={type === "funny_word" ? 2 : 4} aria-invalid={Boolean(errors.content)} required autoFocus /></label>
      {type === "funny_word" && <label>{t.correct}<input dir="auto" maxLength={300} {...register("correctWord")} /></label>}
      <details className="capture-details" open={memory?.description || memory?.tags.length ? true : undefined}><summary>{t.optional}<ChevronDown size={17} /></summary>
        <div className="form-stack"><label>{t.description}<textarea dir="auto" rows={3} maxLength={24000} {...register("description")} /></label>
          <div className="form-grid"><label>{t.date}<input dir="ltr" type="date" {...register("date")} aria-invalid={Boolean(errors.date)} /></label><label>{t.tags}<input dir="auto" maxLength={600} {...register("tags")} /></label></div>
          <label className="check-label"><input type="checkbox" {...register("favorite")} /><Star size={16} />{t.favorite}</label>
        </div>
      </details>
      <section className="capture-media"><div className="button-row">
        <Recorder t={t} disabled={disabled} onAudio={setAudio} onBusy={setRecording} onError={setFileError} />
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => audioInput.current?.click()}><Paperclip size={17} />{t.uploadAudio}</Button>
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => filesInput.current?.click()}><ImagePlus size={17} />{t.choosePhotos}</Button>
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => camera.current?.click()}><Camera size={17} />{t.camera}</Button></div>
        <input ref={audioInput} type="file" accept={audioMimes.join(",")} hidden onChange={e => void select(e.currentTarget, "audio")} />
        <input ref={filesInput} type="file" accept={imageMimes.join(",")} multiple hidden onChange={e => void select(e.currentTarget, "image")} />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => void select(e.currentTarget, "image")} />
        <small>{t.mediaLimit}</small>
        {preparing && <span role="status">{t.loading}</span>}{fileError && <div className="form-error" role="alert">{fileError}</div>}
        {audio && <div className="media-preview-row"><AudioPlayer key={audio.id} attachment={audio} resolve={variant => repository?.media(audio, variant) ?? Promise.resolve("")} t={t} /><Button type="button" variant="ghost" disabled={disabled} onClick={() => remove(audio.id)}>{t.remove}</Button></div>}
        {!!photos.length && <div className="photo-previews">{photos.map(a => <PhotoPreview key={a.id} item={a} get={resolve} remove={() => { if (!disabled) remove(a.id); }} label={t.removeAttachment} />)}</div>}
      </section>
      {Object.keys(errors).length > 0 && <div className="form-error" role="alert">{t.invalid}</div>}
      {uploadError && <div className="form-error" role="alert">{uploadError}</div>}
      {upload !== null && <label>{t.uploading}<progress value={upload} max={1} /></label>}
    </div>
    <footer className="button-row form-actions"><Button type="button" variant="secondary" disabled={disabled} onClick={close}>{t.cancel}</Button><Button disabled={disabled}>{upload !== null ? t.loading : uploadError ? t.retry : t.save}</Button></footer>
  </form></Modal>;
}
