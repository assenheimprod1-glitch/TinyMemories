import { applyFilters, defaultFilters, pageSize, type Child, type Language, type Memory } from "@/features/memories/model";
import { demoData } from "@/features/memories/demo";
import type { Repository } from "./repository";

interface DemoState { children: Child[]; memories: Memory[]; avatars: Record<string, Blob> }
const dbName = "tiny-memories-demo-v1";
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("journal");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function dbOperation<T>(mode: IDBTransactionMode, handler: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("journal", mode);
      const request = handler(transaction.objectStore("journal"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}
export function clearDemo() { return dbOperation("readwrite", store => store.clear()); }

export function demoRepository(language: Language): Repository {
  const seed = demoData(language);
  async function read(): Promise<DemoState> {
    const state: DemoState | undefined = await dbOperation("readonly", store => store.get("state"));
    if (!state) return { ...seed, avatars: {} };
    return {
      ...state,
      children: state.children.map(c => c.approximateAge !== undefined && c.id === "emily" ? { ...c, name: seed.children[0].name } : c),
      memories: state.memories.map(m => m.demo ? { ...m, ...seed.memories.find(x => x.id === m.id), favorite: m.favorite, deletedAt: m.deletedAt } : m),
    };
  }
  let queue = Promise.resolve();
  function change(update: (state: DemoState) => void) {
    const result = queue.then(async () => {
      const state = await read();
      update(state);
      await dbOperation("readwrite", store => store.put(state, "state"));
    });
    queue = result.catch(() => {});
    return result;
  }
  return {
    async children() { return (await read()).children; },
    async stats(childId) {
      const items = (await read()).memories.filter(m => !m.deletedAt && (!childId || m.childId === childId));
      return { total: items.length, funny_word: items.filter(m => m.type === "funny_word").length, funny_sentence: items.filter(m => m.type === "funny_sentence").length,
        audio: items.filter(m => m.attachments.some(a => a.type === "audio")).length, bytes: items.flatMap(m => m.attachments).reduce((sum, a) => sum + a.size, 0) };
    },
    async feed(filters, offset, favorites, trash) {
      const state = await read();
      const items = applyFilters(state.memories, state.children, filters, favorites, trash);
      if (!filters.query && filters.category === "all" && filters.sort === "newest" && !filters.from && !filters.to && !filters.minAge && !filters.maxAge && !filters.photos && !filters.audio && !trash) {
        const example = items.find(m => m.id === "emily-word");
        if (example) items.unshift(...items.splice(items.indexOf(example), 1));
      }
      return items.slice(offset, offset + pageSize + 1);
    },
    async memory(id) {
      const state = await read();
      const items = applyFilters(state.memories, state.children, defaultFilters);
      const index = items.findIndex(m => m.id === id);
      return index < 0 ? null : { memory: items[index], previous: items[index - 1]?.id, next: items[index + 1]?.id };
    },
    saveMemory(memory, _, progress) {
      return change(state => {
        state.memories = [...state.memories.filter(m => m.id !== memory.id), { ...memory, demo: false }];
        progress(1);
      });
    },
    favorite(id, value) { return change(state => { const item = state.memories.find(m => m.id === id); if (item) item.favorite = value; }); },
    trash(id, action) {
      return change(state => {
        if (action === "delete") state.memories = state.memories.filter(m => m.id !== id);
        else { const item = state.memories.find(m => m.id === id); if (item) item.deletedAt = action === "trash" ? new Date().toISOString() : undefined; }
      });
    },
    saveChild(child, avatar) {
      return change(state => {
        const index = state.children.findIndex(c => c.id === child.id);
        if (index < 0) state.children.push(child); else state.children[index] = child;
        if (avatar) state.avatars[child.id] = avatar;
      });
    },
    deleteChild(id) {
      return change(state => { state.children = state.children.filter(c => c.id !== id); state.memories = state.memories.filter(m => m.childId !== id); delete state.avatars[id]; });
    },
    async media(a, variant) { const blob = variant === "preview" ? a.thumbnail ?? a.file : a.file; return blob ? URL.createObjectURL(blob) : a.url ?? ""; },
    async avatar(child) { const { avatars } = await read(); return avatars[child.id] ? URL.createObjectURL(avatars[child.id]) : child.avatar ?? ""; },
    async familyName(name) { localStorage.setItem("tm-demo-family", name); },
    async profile(name) { localStorage.setItem("tm-demo-name", name); },
    async invite() { throw new Error("Requires Supabase"); },
    async members() { return []; },
    async membership() { throw new Error("Requires Supabase"); },
  };
}
