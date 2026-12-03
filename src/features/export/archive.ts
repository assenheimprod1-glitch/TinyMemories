import { strToU8, Zip, ZipPassThrough } from "fflate";
import { ageLabel, messages } from "@/lib/localization";
import { childAge, defaultFilters, pageSize, type Child, type Language, type Memory } from "@/features/memories/model";
import type { Repository } from "@/features/families/repository";

const entities: Record<string, string> = { "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" };
function html(value: string) { return value.replace(/[&<>"']/g, character => entities[character]); }
function cell(value: string) {
  const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'"+value : value;
  return '"'+safe.replace(/"/g,'""')+'"';
}
function safeName(name: string) {
  return name.normalize("NFC").replace(/[^\p{L}\p{N}._ -]/gu,"_").replace(/^\.+|[ .]+$/g,"").slice(0,160) || "attachment";
}
interface Query { childId?: string; year?: string; language: Language }
export async function prepareArchive(repository: Repository, { childId, year, language }: Query, signal?: AbortSignal) {
  const active = { ...defaultFilters, childId: childId || "", from: year ? year+"-01-01" : "", to: year ? year+"-12-31" : "", sort:"recent" as const };
  const children = (await repository.children()).filter(child => !childId || child.id === childId);
  const memories: Memory[] = [];
  for (const trash of [false,true]) {
    for (let offset = 0; ; offset += pageSize) {
      signal?.throwIfAborted();
      const page = await repository.feed(active,offset,false,trash);
      memories.push(...page.slice(0,pageSize));
      if (page.length <= pageSize) break;
    }
  }
  return archive(repository,children,memories,language,signal);
}
export function archive(repository: Repository, children: Child[], memories: Memory[], language: Language, signal?: AbortSignal) {
  const t = messages[language];
  const findChild = new Map(children.map(child => [child.id,child]));
  const records = memories.map(({ attachments,...memory }) => ({
    ...memory, childName:findChild.get(memory.childId)?.name ?? "",
    ageInMonths:childAge(findChild.get(memory.childId),memory.date),
    attachments:attachments.map(a => ({
      id:a.id, type:a.type, name:a.name, mime:a.mime, size:a.size, duration:a.duration,
      file:`media/${safeName(memory.id)}/${safeName(a.id)}-${safeName(a.name)}`,
    })),
  }));
  const manifest = { version:1, exportedAt:new Date().toISOString(), language, memories: records.map(m => ({ id:m.id,childId:m.childId,date:m.date,attachments:m.attachments })) };
  const cleanChildren = children.map(({ id,name,nickname,birthDate,color,approximateAge,avatarPath }) => ({
    id,name,nickname,birthDate,color,approximateAge,avatar:avatarPath ? `profiles/${safeName(id)}-${safeName(avatarPath.split("/").at(-1) || "avatar")}` : undefined,
  }));
  type Entry = { name: string; text?: Iterable<string>; source?: () => Promise<string> };
  function* entries(): Generator<Entry> {
    yield { name:"manifest.json", text:[JSON.stringify(manifest,null,2)] };
    yield { name:"children.json", text:[JSON.stringify(cleanChildren,null,2)] };
    yield { name:"memories.json", text:(function* () {
      yield "[\n";
      for (const [index,record] of records.entries()) yield (index ? ",\n" : "")+JSON.stringify(record);
      yield "\n]\n";
    })() };
    yield { name:"memories.csv", text:(function* () {
      yield "\ufeffid,child_id,child,type,date,age_months,content,correct_word,description,tags,favorite,deleted_at\r\n";
      for (const r of records) yield [r.id,r.childId,r.childName,r.type,r.date,String(r.ageInMonths ?? ""),r.content,r.correctWord,r.description,r.tags.join(", "),String(r.favorite),r.deletedAt || ""].map(cell).join(",")+"\r\n";
    })() };
    yield { name:"index.html", text:(function* () {
      yield `<!doctype html><html lang="${language}" dir="${language==="he"?"rtl":"ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Tiny Memories</title><meta name="robots" content="noindex"><style>
        body{max-width:54rem;margin:2rem auto;padding:0 1rem;background:#faf7f2;color:#3d2d26;font:1rem/1.55 system-ui}article{background:#fffdfa;padding:1rem 1.35rem;border-radius:1rem;margin:1rem 0;border:1px solid #ebe1d7;overflow-wrap:anywhere}img,audio{display:block;max-width:100%;margin:.75rem 0}p{white-space:pre-wrap}small{color:#695349}</style><h1>Tiny Memories</h1><p>${t.tagline}</p>`;
      for (const r of records) {
        const age = ageLabel(r.ageInMonths,findChild.get(r.childId),t);
        yield `<article><small>${html([r.childName,r.date || t.dateUnknown,age,t[r.type],r.deletedAt ? t.trash : ""].filter(Boolean).join(" · "))}</small><h2 dir="auto">${html(r.content)}</h2>`;
        if (r.correctWord) yield `<p>${t.correct} <bdi>${html(r.correctWord)}</bdi></p>`;
        if (r.description) yield `<p dir="auto">${html(r.description)}</p>`;
        for (const a of r.attachments) {
          const url = a.file.split("/").map(encodeURIComponent).join("/");
          if (a.type==="audio") yield `<audio controls preload="none" src="${url}"></audio>`;
          if (a.type==="image") yield `<img loading="lazy" src="${url}" alt="${html(a.name)}">`;
          yield `<a href="${url}" download>${html(a.name)}</a>`;
        }
        yield "</article>";
      }
      yield "</html>";
    })() };
    for (const [index,child] of children.entries()) {
      const name = cleanChildren[index].avatar;
      if (name) yield { name, source: () => repository.avatar(child) };
    }
    for (const [index,m] of memories.entries()) {
      for (const [i,attachment] of m.attachments.entries()) yield { name:records[index].attachments[i].file,source:() => repository.media(attachment) };
    }
  }
  async function* chunks(): AsyncGenerator<Uint8Array> {
    let queue: Uint8Array[] = [];
    let zipError: Error | null = null;
    const zip = new Zip((error, data) => { if (error) zipError=error; else queue.push(data); });
    function* flush() {
      if (zipError) throw zipError;
      const next = queue; queue = [];
      yield* next;
    }
    let total = 0;
    for (const entry of entries()) {
      signal?.throwIfAborted();
      const file = new ZipPassThrough(entry.name);
      zip.add(file);
      if (entry.text) for (const part of entry.text) { file.push(strToU8(part)); yield* flush(); }
      if (entry.source) {
        const url = await entry.source();
        let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
        try {
          const response = await fetch(url,{cache:"no-store", signal});
          if (!response.ok || !response.body) throw new Error("An original media file is unavailable");
          reader = response.body.getReader();
          for (;;) {
            const {done,value} = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total >= 3_800_000_000) throw new Error("Split the export by child or year");
            file.push(value);
            yield* flush();
          }
        } finally {
          if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock(); }
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        }
      }
      file.push(new Uint8Array(),true);
      yield* flush();
    }
    zip.end();
    yield* flush();
  }
  const generator = chunks();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const item = await generator.next();
        if (item.done) controller.close(); else controller.enqueue(item.value);
      } catch (error) { controller.error(error); }
    },
    async cancel() { await generator.return(undefined); },
  });
}
