"use client";
import { useCallback } from "react";
import { UserRound } from "lucide-react";
import { useJournal } from "@/components/layout/journal-context";
import type { Child } from "@/features/memories/model";
import { useMedia } from "@/features/media/use-media";

export function Avatar({ child, large = false }: { child?: Child; large?: boolean }) {
  const { repository } = useJournal();
  const load = useCallback(async () => child && repository ? repository.avatar(child) : "", [child, repository]);
  const { url } = useMedia(load, Boolean(child));
  return <span className={`avatar ${large ? "avatar-large" : ""}`} style={{ backgroundColor: child?.color || "#ead2c3" }} aria-hidden="true">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {url ? <img src={url} alt="" loading="lazy" /> : child?.name?.slice(0, 1) || <UserRound size={18} />}
  </span>;
}
