import type { Client } from "@/lib/supabase/client";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { baseMime, thumbnailOf } from "@/features/media/files";
import { pageSize, type Attachment, type Language, type Memory } from "@/features/memories/model";
import type { Database, Json } from "@/types/database";
import type { Account, Repository, Stats } from "./repository";

type Table<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
type MemoryResult = Table<"memories"> & { attachments: Table<"memory_attachments">[]; favorite: boolean; previous?: string; next?: string };
type Response<T> = { data: T; error: unknown };
function expect<T>({ data, error }: Response<T>): T {
  if (error) throw error;
  return data;
}
function mapMemory(value: MemoryResult): Memory {
  return {
    id: value.id, childId: value.child_id, content: value.content, type: value.type, createdAt: value.created_at, updatedAt: value.updated_at,
    date: value.memory_date ?? "", correctWord: value.correct_word ?? "", description: value.description ?? "", tags: value.tags,
    favorite: value.favorite, deletedAt: value.deleted_at ?? undefined, attachments: value.attachments.map(a => ({
      id: a.id, type: a.type, path: a.storage_path, thumbnailPath: a.thumbnail_path ?? undefined, name: a.original_filename,
      mime: a.mime_type, size: a.size_bytes, duration: a.duration_seconds ?? undefined,
    })),
  };
}
function bucket(type: Attachment["type"]) { return type === "audio" ? "memory-audio" : "memory-images"; }
function fileExtension(mime: string) {
  const extensions: Record<string, string> = { "image/jpeg": "jpg", "audio/mp4": "m4a", "audio/m4a": "m4a", "audio/x-m4a": "m4a", "audio/x-wav": "wav", "audio/mpeg": "mp3" };
  return extensions[baseMime(mime)] || baseMime(mime).split("/")[1];
}
export async function loadAccount(client: Client): Promise<Account | null> {
  const { data, error } = await client.auth.getUser();
  if (error) {
    if (error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403) return null;
    throw error;
  }
  if (!data.user) return null;
  const user = data.user;
  const [profile, memberships, families] = await Promise.all([
    client.from("profiles").select("display_name,preferred_language").eq("id", user.id).maybeSingle(),
    client.from("family_members").select("family_id,role").eq("user_id", user.id),
    client.from("families").select("id,name").order("created_at"),
  ]);
  const p = expect(profile);
  const roles = new Map((expect(memberships) ?? []).map(m => [m.family_id, m.role]));
  return { id: user.id, email: user.email ?? "", name: p?.display_name ?? "", language: p?.preferred_language as Language | undefined,
    families: (expect(families) ?? []).flatMap(f => { const role = roles.get(f.id); return role ? [{ ...f, role }] : []; }),
  };
}
export async function createFamily(client: Client, name: string) {
  const id = expect(await client.rpc("create_family", { family_name: name }));
  if (!id) throw new Error("Family creation did not return an ID");
  return id;
}
export async function acceptInvitation(client: Client, token: string) {
  const id = expect(await client.rpc("accept_family_invite", { token }));
  if (!id) throw new Error("Invitation acceptance did not return a family");
  return id;
}
async function upload(client: Client, name: string, path: string, blob: Blob, progress?: (n: number) => void) {
  const { data: { session }, error } = await client.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error("Please sign in again");
  const url = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${name}/${path.split("/").map(encodeURIComponent).join("/")}`;
  try {
    await new Promise<void>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", url);
      request.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
      request.setRequestHeader("apikey", supabaseKey);
      request.setRequestHeader("Content-Type", baseMime(blob.type));
      request.setRequestHeader("Cache-Control", "no-store");
      request.setRequestHeader("x-upsert", "false");
      request.timeout = 180000;
      request.upload.onprogress = event => { if (event.lengthComputable) progress?.(event.loaded / event.total); };
      request.onload = () => { if (request.status >= 200 && request.status < 300) resolve(); else reject(new Error("Upload failed")); };
      request.onerror = request.ontimeout = request.onabort = () => reject(new Error("Upload interrupted"));
      request.send(blob);
    });
  } catch (error) {
    // The server may have accepted the exact same object before the response disconnected.
    const previous = await client.storage.from(name).info(path);
    if (previous.error || previous.data?.size !== blob.size) throw error;
  }
  progress?.(1);
}
async function clean(client: Client, family: string) {
  const rows = expect(await client.rpc("cleanup_media", { family })) ?? [];
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const entries = groups.get(row.bucket) || [];
    entries.push(row);
    groups.set(row.bucket, entries);
  }
  await Promise.all(Array.from(groups, async ([name, entries]) => {
    expect(await client.storage.from(name).remove(entries.map(entry => entry.path)));
  }));
  expect(await client.rpc("acknowledge_cleanup", { family }));
}
export function supabaseRepository(client: Client, family: string, user: string): Repository {
  const isUuid = (id: string) => /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);
  const maybeCleanup = () => { void clean(client, family).catch(() => {}); };
  let cleaned = false;
  async function sign(name: string, path: string, download?: string) {
    const data = expect(await client.storage.from(name).createSignedUrl(path, 180, download ? { download } : undefined));
    return data?.signedUrl ?? "";
  }
  return {
    async children() {
      if (!cleaned) { cleaned = true; maybeCleanup(); }
      const data = expect(await client.from("children").select("*").eq("family_id", family).order("created_at")) ?? [];
      return data.map(c => ({ id: c.id, name: c.name, nickname: c.nickname ?? "", birthDate: c.birth_date, color: c.accent_color, avatarPath: c.avatar_path ?? undefined }));
    },
    async stats(child) {
      const data = expect(await client.rpc("journal_stats", { family, child: child || undefined }));
      return data as unknown as Stats;
    },
    async feed(f, offset, favorites, trash) {
      const data = expect(await client.rpc("journal_feed", {
        family, child: f.childId || undefined, category: f.category, search_text: f.query, date_from: f.from || undefined, date_to: f.to || undefined,
        min_age: f.minAge ? Number(f.minAge) : undefined, max_age: f.maxAge ? Number(f.maxAge) : undefined, has_audio: f.audio,
        has_photos: f.photos, favorites_only: favorites ?? false, in_trash: trash ?? false, sort_by: f.sort, skip_rows: offset, take_rows: pageSize + 1,
      })) ?? [];
      return data.map(value => mapMemory(value as unknown as MemoryResult));
    },
    async memory(id) {
      if (!isUuid(id)) return null;
      const item = expect(await client.rpc("journal_detail", { family, memory: id })) as unknown as MemoryResult | null;
      return item ? { memory: mapMemory(item), previous: item.previous, next: item.next } : null;
    },
    async saveMemory(memory, previous, progress) {
      const files: Json[] = [];
      const total = memory.attachments.reduce((sum, a) => sum + (a.file?.size ?? 0) + (a.thumbnail?.size ?? 0), 0);
      let sent = 0;
      async function stage(name: string, path: string, blob: Blob) {
        await upload(client, name, path, blob, value => progress(0.95 * (sent + blob.size * value) / total));
        sent += blob.size;
      }
      for (const attachment of memory.attachments) {
        const prefix = `${family}/${memory.childId}/${memory.id}`;
        const name = bucket(attachment.type);
        const path = attachment.path ?? `${prefix}/${attachment.id}.${fileExtension(attachment.mime)}`;
        const thumbnail = attachment.thumbnail ? `${prefix}/${attachment.id}-1.${fileExtension(attachment.thumbnail.type)}` : attachment.thumbnailPath;
        if (attachment.file) await stage(name, path, attachment.file);
        if (attachment.thumbnail && thumbnail) await stage(name, thumbnail, attachment.thumbnail);
        files.push({
          id: attachment.id, type: attachment.type, storage_path: path, thumbnail_path: thumbnail, original_filename: attachment.name.slice(0, 255),
          mime_type: attachment.mime, size_bytes: attachment.size, duration_seconds: attachment.duration,
        });
      }
      expect(await client.rpc("save_memory", { family, item: {
        id: memory.id, child_id: memory.childId, type: memory.type, content: memory.content, correct_word: memory.correctWord, description: memory.description,
        memory_date: memory.date || null, tags: memory.tags,
      }, files, starred: memory.favorite, expected_at: previous?.updatedAt }));
      progress(1);
      if (previous) maybeCleanup();
    },
    async favorite(id, value) {
      if (value) {
        const result = await client.from("memory_favorites").insert({ memory_id: id, user_id: user });
        if (result.error?.code !== "23505") expect(result);
      } else expect(await client.from("memory_favorites").delete().eq("memory_id", id).eq("user_id", user));
    },
    async trash(id, action) {
      expect(await client.rpc("change_memory_state", { family, memory: id, action }));
      if (action === "delete") maybeCleanup();
    },
    async saveChild(child, avatar) {
      const existing = expect(await client.from("children").select("id").eq("id", child.id).eq("family_id", family).maybeSingle());
      const item = { name: child.name, nickname: child.nickname || null, birth_date: child.birthDate, accent_color: child.color };
      if (!existing) expect(await client.from("children").insert({ id: child.id, family_id: family, ...item }));
      let path: string | undefined;
      if (avatar) {
        const thumb = await thumbnailOf(avatar);
        path = `${family}/${child.id}/${crypto.randomUUID()}.${fileExtension(thumb.type)}`;
        await upload(client, "avatars", path, thumb);
      }
      if (existing || path) expect(await client.from("children").update({ ...item, ...(path && { avatar_path: path }) }).eq("id", child.id).eq("family_id", family).select("id").single());
      if (path) maybeCleanup();
    },
    async deleteChild(id) {
      expect(await client.from("children").delete().eq("id", id).eq("family_id", family).select("id").single());
      maybeCleanup();
    },
    async media(a, variant) {
      const file = variant === "preview" ? a.thumbnail ?? a.file : a.file;
      if (file) return URL.createObjectURL(file);
      const path = variant === "preview" ? a.thumbnailPath || a.path : a.path;
      return path ? sign(bucket(a.type), path, variant === "download" ? a.name : undefined) : "";
    },
    async avatar(child) { return child.avatarPath ? sign("avatars", child.avatarPath) : ""; },
    async familyName(name) { expect(await client.from("families").update({ name }).eq("id", family).select("id").single()); },
    async profile(name, language) { expect(await client.from("profiles").update({ display_name: name, preferred_language: language }).eq("id", user).select("id").single()); },
    async invite(email, role) {
      const token = expect(await client.rpc("invite_family", { family, invite_email: email, invite_role: role }));
      if (!token) throw new Error("Invitation could not be created");
      return token;
    },
    async members() { return expect(await client.rpc("list_family_members", { family })) ?? []; },
    async membership(id, role) { expect(await client.rpc("change_member", { family, member: id, new_role: role })); },
  };
}
