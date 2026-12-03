export const memoryTypes = ["funny_word", "funny_sentence", "funny_story", "milestone", "special_moment", "other"] as const;
export type MemoryType = typeof memoryTypes[number];
export type Language = "he" | "en";
export type Role = "owner" | "editor" | "viewer";

export interface Child {
  id: string;
  name: string;
  nickname: string;
  birthDate: string;
  color: string;
  avatar?: string;
  avatarPath?: string;
  approximateAge?: number;
}
export interface Attachment {
  id: string;
  type: "image" | "audio" | "video";
  url?: string;
  preview?: string;
  path?: string;
  thumbnailPath?: string;
  file?: Blob;
  thumbnail?: Blob;
  name: string;
  mime: string;
  size: number;
  duration?: number;
}
export interface Memory {
  id: string;
  childId: string;
  type: MemoryType;
  content: string;
  correctWord: string;
  description: string;
  date: string;
  createdAt: string;
  updatedAt?: string;
  tags: string[];
  favorite: boolean;
  attachments: Attachment[];
  demo?: boolean;
  deletedAt?: string;
}
export interface Filters {
  childId: string;
  category: MemoryType | "all" | "audio" | "favorites";
  query: string;
  from: string;
  to: string;
  minAge: string;
  maxAge: string;
  photos: boolean;
  audio: boolean;
  sort: "newest" | "oldest" | "recent";
}
export const defaultFilters: Filters = {
  childId: "", category: "all", query: "", from: "", to: "", minAge: "", maxAge: "", photos: false, audio: false, sort: "newest",
};
export const pageSize = 12;

export function today() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
export function ageInMonths(birth: string, date: string) {
  if (!birth || !date || date < birth) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [by, bm, bd] = birth.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (y - by) * 12 + m - bm - Number(d < Math.min(lastDay, bd));
}
export function childAge(child: Child | undefined, date: string) {
  return child?.approximateAge !== undefined ? child.approximateAge * 12 : ageInMonths(child?.birthDate ?? "", date);
}
export function localDate(date: string, language: Language, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(language === "he" ? "he-IL" : "en", { timeZone: "UTC", ...options }).format(new Date(date));
}
export function applyFilters(memories: Memory[], children: Child[], f: Filters, favorites = false, trash = false) {
  const needle = f.query.trim().normalize("NFKC").toLocaleLowerCase();
  return memories.filter(m => {
    const child = children.find(c => c.id === m.childId);
    const age = childAge(child, m.date);
    const audio = m.attachments.some(a => a.type === "audio");
    return Boolean(m.deletedAt) === trash && (!favorites || m.favorite)
      && (!f.childId || m.childId === f.childId)
      && (f.category === "all" || f.category === m.type || (f.category === "audio" && audio) || (f.category === "favorites" && m.favorite))
      && (!f.from || m.date >= f.from) && (!f.to || (!!m.date && m.date <= f.to))
      && (!f.minAge || (age !== null && age >= Number(f.minAge) * 12))
      && (!f.maxAge || (age !== null && age < (Number(f.maxAge) + 1) * 12))
      && (!f.photos || m.attachments.some(a => a.type === "image")) && (!f.audio || audio)
      && (!needle || [m.content, m.correctWord, m.description, child?.name, child?.nickname, ...m.tags].some(value => value?.normalize("NFKC").toLocaleLowerCase().includes(needle)));
  }).sort((a, b) => {
    if (f.sort === "recent") return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
    if (!a.date || !b.date) return Number(!a.date) - Number(!b.date);
    return (f.sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
  });
}
