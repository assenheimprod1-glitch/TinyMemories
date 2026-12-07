"use client";
import { useEffect, useState } from "react";
import { BookHeart, BookOpen, CalendarDays, ChevronDown, Heart, Mic, Plus, Quote, Search, SlidersHorizontal, Sparkles, MessageCircle, Trash2 } from "lucide-react";
import { useJournal } from "@/components/layout/journal-context";
import { openMemoryForm } from "@/components/layout/journal-shell";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/features/children/avatar";
import type { Stats } from "@/features/families/repository";
import { ageLabel } from "@/lib/localization";
import { childAge, defaultFilters, localDate, memoryTypes, pageSize, today, type Filters, type Memory } from "./model";
import { MemoryCard, typeIcon } from "./card";
const categories = ["all", ...memoryTypes, "favorites", "audio"] as const;
const statItems = [{ key: "total", Icon: BookHeart, tone: "pink" }, { key: "funny_word", Icon: Quote, tone: "peach" }, { key: "funny_sentence", Icon: MessageCircle, tone: "purple" }, { key: "audio", Icon: Mic, tone: "green" }] as const;
type View = "home" | "timeline" | "favorites" | "trash";
export function Feed({ view = "home" }: { view?: View }) {
  const j = useJournal();
  const { t, repository } = j;
  const [filter, setFilter] = useState(defaultFilters);
  const [query, setQuery] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [paging, setPaging] = useState({ scope: "", page: 0 });
  const [result, setResult] = useState<{ key: string; selection: string; items: Memory[]; more: boolean; error: boolean }>({ key: "", selection: "", items: [], more: false, error: false });
  const [stats, setStats] = useState<Stats>();
  const [group, setGroup] = useState<"year" | "month" | "age">("month");
  const filterKey = JSON.stringify({ ...filter, childId: j.childId });
  const selection = JSON.stringify([j.family?.id, j.demo ? j.language : "", view, j.childId]);
  const scope = JSON.stringify([selection, filterKey, j.version]);
  const page = paging.scope === scope ? paging.page : 0;
  const key = JSON.stringify([scope, page]);
  const loading = key !== result.key;
  const items = result.selection === selection ? result.items : [];
  const filtered = Boolean(query || filter.category !== "all" || filter.from || filter.to || filter.minAge || filter.maxAge || filter.audio || filter.photos);
  useEffect(() => {
    const timeout = setTimeout(() => setFilter(f => ({ ...f, query })), 280);
    return () => clearTimeout(timeout);
  }, [query]);
  useEffect(() => {
    if (!repository) return;
    let live = true;
    repository.feed(JSON.parse(filterKey), page * pageSize, view === "favorites", view === "trash").then(rows => {
      if (live) setResult(previous => ({ key, selection, items: page ? [...previous.items, ...rows.slice(0, pageSize).filter(row => !previous.items.some(m => m.id === row.id))] : rows.slice(0, pageSize), more: rows.length > pageSize, error: false }));
    }).catch(() => { if (live) setResult(previous => ({ key, selection, items: previous.selection === selection ? previous.items : [], more: false, error: true })); });
    return () => { live = false; };
  }, [filterKey, key, page, repository, selection, view]);
  useEffect(() => {
    if (!repository || view !== "home") return;
    let live = true;
    repository.stats(j.childId).then(value => { if (live) setStats(value); }).catch(() => {});
    return () => { live = false; };
  }, [j.childId, j.version, repository, view]);
  function update<K extends keyof Filters>(field: K, value: Filters[K]) { setFilter(current => ({ ...current, [field]: value })); }
  const selectedChild = j.children.find(c => c.id === j.childId) || j.children[0];
  const canEdit = j.family?.role !== "viewer";
  const grouped = new Map<string, Memory[]>();
  for (const m of items) {
    const c = j.children.find(child => child.id === m.childId);
    const age = childAge(c, m.date);
    const dateOptions = group === "year" ? { year: "numeric" as const } : { month: "long" as const, year: "numeric" as const };
    const label = group === "age" ? (age === null ? t.dateUnknown : ageLabel(Math.floor(age / 12) * 12, c, t)) : m.date ? localDate(m.date, j.language, dateOptions) : t.noYear;
    grouped.set(label, [...(grouped.get(label) || []), m]);
  }
  const heading = view === "home" ? t.recent : view === "timeline" ? t.timeline : view === "favorites" ? t.favorites : t.trash;
  const subtitle = view === "home" ? t.archiveText : view === "timeline" ? t.timelineText : view === "favorites" ? t.favoritesText : "";
  if (j.error) return <div className="empty-state panel"><p>{t.loadError}</p><Button onClick={() => { void j.reload(); j.refresh(); }}>{t.retry}</Button></div>;
  if (j.ready && !repository) return <FamilyWelcome />;
  return <>
    {view === "home" && <>
      <section className="hero">
        <div className="hero-copy">
          <span className="hero-eyebrow"><Sparkles size={15} />{j.account?.name ? `${t.hello}, ${j.account.name}` : t.welcome}</span>
          <h1>{t.heroTitle.split("\n").map(line => <span key={line}>{line}</span>)}</h1>
          <p>{t.heroText}</p>{canEdit && <Button onClick={openMemoryForm}><Plus size={19} />{t.add}</Button>}
        </div>
        <div className="hero-art" aria-hidden="true" />
        {selectedChild && <div className="hero-child child-select">
          <Avatar child={selectedChild} /><div><b>{selectedChild.name}</b><span>{ageLabel(childAge(selectedChild, today()), selectedChild, t) || t.child}</span></div><ChevronDown size={15} />
          <select aria-label={t.child} value={j.childId} onChange={e => j.setChildId(e.target.value)}><option value="">{t.allChildren}</option>{j.children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </div>}
      </section>
      <section className="stats-grid" aria-label={t.yourMemories}>{statItems.map(({ key, Icon, tone }) => <button type="button" className="stat-tile panel" key={key} onClick={() => update("category", key === "total" ? "all" : key)}><span className={`stat-icon tone-${tone}`}><Icon size={21} strokeWidth={1.8} /></span><span><strong>{stats?.[key] ?? "–"}</strong><span>{t[key]}</span></span></button>)}</section>
    </>}
    <section className="feed" aria-busy={loading}><header className="feed-heading"><div><h2>{heading}</h2>{subtitle && <p>{subtitle}</p>}</div>
      {view === "timeline" && <label className="group-select"><CalendarDays size={16} /><select aria-label={t.group} value={group} onChange={e => setGroup(e.target.value as typeof group)}><option value="month">{t.byMonth}</option><option value="year">{t.byYear}</option><option value="age">{t.byAge}</option></select></label>}
    </header>
    {view !== "trash" && <div className="feed-controls"><div className="search-row">
      <label className="search-input"><Search size={20} /><input dir="auto" aria-label={t.search} type="search" placeholder={t.search} value={query} onChange={e => setQuery(e.target.value)} /></label>
      <Button variant="secondary" className="filter-toggle" aria-expanded={advanced} aria-controls={advanced ? "journal-filters" : undefined} onClick={() => setAdvanced(!advanced)}><SlidersHorizontal size={17} />{t.filters}</Button></div>
      {advanced && <div id="journal-filters" className="advanced panel form-grid">
        <label>{t.child}<select value={j.childId} onChange={e => j.setChildId(e.target.value)}><option value="">{t.allChildren}</option>{j.children.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>{t.sort}<select value={filter.sort} onChange={e => update("sort", e.target.value as Filters["sort"])}><option value="newest">{t.newest}</option><option value="oldest">{t.oldest}</option><option value="recent">{t.recentSort}</option></select></label>
        <label>{t.from}<input type="date" value={filter.from} onChange={e => update("from", e.target.value)} /></label><label>{t.to}<input type="date" value={filter.to} onChange={e => update("to", e.target.value)} /></label>
        <label>{t.minAge}<input type="number" min="0" value={filter.minAge} onChange={e => update("minAge", e.target.value)} /></label><label>{t.maxAge}<input type="number" min="0" value={filter.maxAge} onChange={e => update("maxAge", e.target.value)} /></label>
        <label className="check-label"><input type="checkbox" checked={filter.photos} onChange={e => update("photos", e.target.checked)} />{t.onlyPhotos}</label><label className="check-label"><input type="checkbox" checked={filter.audio} onChange={e => update("audio", e.target.checked)} />{t.onlyAudio}</label>
      </div>}
      <div className="category-list" aria-label={t.filters}>{categories.filter(c => view !== "favorites" || c !== "favorites").map(category => {
        const Icon = category === "all" ? BookOpen : category === "favorites" ? Heart : category === "audio" ? Mic : typeIcon[category];
        return <button type="button" key={category} className={`filter-chip ${filter.category === category ? "selected" : ""}`} aria-pressed={filter.category === category} onClick={() => update("category", category)}><Icon size={15} />{t[category]}</button>;
      })}</div>
    </div>}
    {loading && !items.length && <div className="memory-grid" aria-label={t.loading} aria-busy="true"><div className="skeleton" /><div className="skeleton" /></div>}
    {!loading && result.error && <div className="empty-state panel"><p>{t.loadError}</p><Button onClick={j.refresh}>{t.retry}</Button></div>}
    {!loading && !items.length && !result.error && <div className="empty-state panel"><span className="stat-icon tone-peach">{view === "trash" ? <Trash2 /> : <BookHeart />}</span><h3>{t.empty}</h3><p>{filtered ? t.noResults : view !== "trash" ? t.emptyNew : ""}</p>
      {filtered ? <Button variant="secondary" onClick={() => { setFilter(defaultFilters); setQuery(""); }}>{t.clear}</Button> : canEdit && view === "home" && <Button onClick={openMemoryForm}><Plus size={18} />{t.add}</Button>}
    </div>}
    {view === "timeline" && items.length > 0 ? <div className="timeline-list">{Array.from(grouped, ([label, memories]) => <section className="timeline-group" key={label}><h3>{label}</h3><div>{memories.map(m => <MemoryCard key={m.id} memory={m} />)}</div></section>)}</div>
      : <div className="memory-grid">{items.map(m => <MemoryCard key={m.id} memory={m} trash={view === "trash"} />)}</div>}
    {result.more && <div className="load-more"><Button variant="secondary" disabled={loading} onClick={() => setPaging({scope, page: page + 1})}>{loading ? t.loading : t.more}</Button></div>}
    </section>
  </>;
}
export function FamilyWelcome() {
  const j = useJournal();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <div className="empty-state panel"><BookHeart size={32} /><h1>{j.t.createFamily}</h1>
    <form className="form-stack" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError(false);
      try { await j.create(name.trim()); } catch { setError(true); } finally { setBusy(false); }
    }}><label>{j.t.familyName}<input value={name} onChange={e => setName(e.target.value)} required maxLength={120} dir="auto" /></label>
      {error && <p role="alert">{j.t.saveError}</p>}<Button disabled={busy || !name.trim()}>{j.t.createFamily}</Button><Button type="button" variant="ghost" onClick={() => void j.logout()}>{j.t.logout}</Button>
    </form></div>;
}
