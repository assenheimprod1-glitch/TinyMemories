"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prepareFile, recordingLimit, timeLabel } from "@/features/media/files";
import type { Attachment } from "@/features/memories/model";
import type { Messages } from "@/lib/localization";

export function Recorder({ t, disabled, onAudio, onBusy, onError }: { t: Messages; disabled: boolean; onAudio: (a: Attachment) => void; onBusy: (busy: boolean) => void; onError: (error: string) => void }) {
  const resources = useRef<{ stream?: MediaStream; timer?: number; frame?: number; context?: AudioContext; generation: number }>({ generation: 0 });
  const recorder = useRef<MediaRecorder | null>(null);
  const [state, setState] = useState<"idle" | "starting" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  function release(current: typeof resources.current) {
    current.stream?.getTracks().forEach(track => track.stop());
    window.clearInterval(current.timer);
    if (current.frame) cancelAnimationFrame(current.frame);
    if (current.context) void current.context.close().catch(() => {});
    current.stream = undefined;
    current.context = undefined;
  }
  useEffect(() => {
    const current = resources.current;
    return () => { current.generation++; release(current); };
  }, []);

  async function start() {
    const current = resources.current;
    const generation = ++current.generation;
    setState("starting");
    setElapsed(0);
    onBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("Unsupported recorder");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== current.generation) { stream.getTracks().forEach(track => track.stop()); return; }
      current.stream = stream;
      const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"].find(value => MediaRecorder.isTypeSupported(value));
      const instance = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const parts: Blob[] = [];
      const startTime = performance.now();
      recorder.current = instance;
      instance.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      instance.onerror = () => {
        if (generation !== current.generation) return;
        current.generation++;
        release(current);
        recorder.current = null;
        setState("idle");
        onBusy(false);
        onError(t.micError);
      };
      instance.onstop = async () => {
        if (generation !== current.generation) return;
        release(current);
        recorder.current = null;
        const format = instance.mimeType || parts[0]?.type || "";
        const ext = format.includes("mp4") ? "m4a" : format.includes("ogg") ? "ogg" : "webm";
        const duration = Math.min(recordingLimit, (performance.now() - startTime) / 1000);
        try {
          const attachment = await prepareFile(new File(parts, `voice.${ext}`, { type: format }), "audio", duration);
          if (generation === current.generation) onAudio(attachment);
        } catch {
          if (generation === current.generation) onError(t.mediaError);
        } finally {
          if (generation === current.generation) { setState("idle"); onBusy(false); }
        }
      };
      instance.start(250);
      setState("recording");
      current.timer = window.setInterval(() => {
        const seconds = (performance.now() - startTime) / 1000;
        setElapsed(seconds);
        if (seconds >= recordingLimit && instance.state === "recording") instance.stop();
      }, 100);
      if (typeof AudioContext !== "undefined") {
        try {
          const context = new AudioContext();
          current.context = context;
          const analyser = context.createAnalyser();
          analyser.fftSize = 256;
          context.createMediaStreamSource(stream).connect(analyser);
          const data = new Uint8Array(analyser.fftSize);
          let time = 0;
          function draw(now: number) {
            if (now - time > 65) {
              analyser.getByteTimeDomainData(data);
              setLevel(Math.min(1, data.reduce((sum, sample) => sum + Math.abs(sample - 128), 0) / (data.length * 18)));
              time = now;
            }
            current.frame = requestAnimationFrame(draw);
          }
          current.frame = requestAnimationFrame(draw);
        } catch { /* Recording also works without the live waveform. */ }
      }
    } catch {
      release(current);
      setState("idle");
      onBusy(false);
      onError(t.micError);
    }
  }
  if (state === "recording") return <div className="recording">
    <Button variant="secondary" type="button" onClick={() => { if (recorder.current?.state === "recording") recorder.current.stop(); }}><Square size={15} />{t.stop}</Button>
    <span role="status" aria-label={t.recording} className="recording-time" dir="ltr">{timeLabel(elapsed)}</span>
    <span className="waveform" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ height: 4 + (i * 13 % 19) * level }} />)}</span>
  </div>;
  return <Button variant="secondary" type="button" disabled={disabled || state === "starting"} onClick={() => void start()}><Mic size={17} />{state === "starting" ? t.loading : t.record}</Button>;
}
