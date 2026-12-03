import type { Attachment, Child, Filters, Language, Memory, Role } from "@/features/memories/model";

export interface Family { id: string; name: string; role: Role }
export interface Account { id: string; email: string; name: string; language?: Language; families: Family[] }
export interface Member { id: string; name: string; role: Role; self: boolean }
export interface Stats { total: number; funny_word: number; funny_sentence: number; audio: number; bytes: number }
export interface Repository {
  children(): Promise<Child[]>;
  stats(childId: string): Promise<Stats>;
  feed(filters: Filters, offset: number, favorites?: boolean, trash?: boolean): Promise<Memory[]>;
  memory(id: string): Promise<{ memory: Memory; previous?: string; next?: string } | null>;
  saveMemory(memory: Memory, previous: Memory | undefined, progress: (value: number) => void): Promise<void>;
  favorite(id: string, value: boolean): Promise<void>;
  trash(id: string, action: "trash" | "restore" | "delete"): Promise<void>;
  saveChild(child: Child, avatar?: File): Promise<void>;
  deleteChild(id: string): Promise<void>;
  media(attachment: Attachment, variant?: "preview" | "download"): Promise<string>;
  avatar(child: Child): Promise<string>;
  familyName(name: string): Promise<void>;
  profile(name: string, language: Language): Promise<void>;
  invite(email: string, role: "editor" | "viewer"): Promise<string>;
  members(): Promise<Member[]>;
  membership(id: string, role?: Role): Promise<void>;
}
