"use client";
import { Download, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { timeLabel } from "@/features/media/files";
import type { Messages } from "@/lib/localization";
import type { Attachment } from "@/features/memories/model";

const bars = [7, 12, 9, 16, 23, 29, 17, 9, 21, 24, 15, 8, 16, 25, 31, 19, 13, 10, 23, 16, 10, 20, 27, 18, 12, 8, 15, 22, 13, 7];
export function AudioPlayer({ attachment, resolve, t }: { attachment: Attachment; resolve: (variant?: "download") => Promise<string>; t: Messages }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(attachment.duration || 0);
  const [time, setTime] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const ownedUrl = useRef("");
  useEffect(() => () => { if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current); }, []);
  async function play() {
    const element = audio.current;
    if (!element || busy) return;
    if (!element.paused) { element.pause(); return; }
    setError(false);
    setBusy(true);
    try {
      if (!element.getAttribute("src")) {
        const url = await resolve();
        if (!url || audio.current !== element) {
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
          throw new Error("Audio unavailable");
        }
        if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
        ownedUrl.current = url.startsWith("blob:") ? url : "";
        element.src = url;
      }
      await element.play();
    } catch { element.removeAttribute("src"); setError(true); }
    finally { setBusy(false); }
  }
  async function download() {
    try {
      const url = await resolve("download");
      const a = document.createElement("a");
      if (!url) throw new Error("Audio unavailable");
      a.href = url; a.download = attachment.name; a.click();
      if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url),1000);
    } catch { setError(true); }
  }
  return <div className="audio-player">
    <audio ref={audio} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onLoadedMetadata={e => { if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration); }} />
    <button className="audio-play" type="button" aria-label={playing ? t.pause : t.play} disabled={busy} onClick={() => void play()}>{playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}</button>
    <div className="audio-progress" dir="ltr">
      <div className="waveform" aria-hidden="true">{bars.map((height, i) => <i key={i} style={{ height, opacity: duration && i / bars.length < time / duration ? 1 : 0.42 }} />)}</div>
      <input aria-label={t.seek} type="range" min={0} max={duration || 1} step=".01" value={time} onChange={e => { if (audio.current?.getAttribute("src")) { audio.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)); } }} />
    </div>
    <small dir="ltr">{time ? `${timeLabel(time)} / ` : ""}{timeLabel(duration)}</small>
    <button className="icon-button audio-download" type="button" aria-label={t.download} onClick={() => void download()}><Download size={16} /></button>
    {error && <small role="alert">{t.audioUnavailable}</small>}
  </div>;
}
