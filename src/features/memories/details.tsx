"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useJournal } from "@/components/layout/journal-context";
import type { Repository } from "@/features/families/repository";
import { MemoryCard } from "./card";
export function MemoryDetails({ id }: { id: string }) {
  const j = useJournal();
  const router = useRouter();
  const { repository, version, t } = j;
  const [result, setResult] = useState<{ id: string; repository: Repository; value: Awaited<ReturnType<Repository["memory"]>>; error: boolean }>();
  useEffect(() => {
    if (!repository) return;
    let live = true;
    repository.memory(id).then(value => { if (live) setResult({ id, repository, value, error: false }); }).catch(() => { if (live) setResult({ id, repository, value: null, error: true }); });
    return () => { live = false; };
  }, [id, repository, version]);
  const Start = j.language === "he" ? ChevronRight : ChevronLeft;
  const End = j.language === "he" ? ChevronLeft : ChevronRight;
  const current = result?.id === id && result.repository === repository ? result : undefined;
  const value = current?.value;
  return <section className="details-page"><Button asChild variant="ghost"><Link href="/"><Start size={18} />{t.back}</Link></Button>
  {!repository && j.ready ? <div className="empty-state panel">{t.unavailable}</div> : !current ? <div className="skeleton" aria-label={t.loading} /> : current.error ? <div className="empty-state panel">{t.loadError}<Button onClick={j.refresh}>{t.retry}</Button></div>
    : !value ? <div className="empty-state panel">{t.unavailable}</div> : <>
      <MemoryCard key={value.memory.id} memory={value.memory} detail onDeleted={() => router.push("/")} />
      <nav className="details-nav">
        {value.previous && <Button variant="secondary" asChild><Link href={`/memories/${value.previous}`}><Start size={17} />{t.previous}</Link></Button>}
        {value.next && <Button variant="secondary" asChild><Link href={`/memories/${value.next}`}>{t.next}<End size={17} /></Link></Button>}
      </nav>
    </>}
  </section>;
}