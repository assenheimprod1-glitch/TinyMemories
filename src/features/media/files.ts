import type { Attachment } from "@/features/memories/model";

export const imageMimes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
export const audioMimes = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/aac", "audio/flac", "audio/x-m4a", "audio/m4a"];
export const recordingLimit = (() => {
  const seconds = Number(process.env.NEXT_PUBLIC_MAX_RECORDING_SECONDS || 300);
  return Number.isInteger(seconds) && seconds > 0 && seconds <= 1800 ? seconds : 300;
})();
export function baseMime(mime: string) { return mime.split(";")[0].trim().toLowerCase(); }
export function supportedFile(file: File, type: "image" | "audio") {
  const mimes = type === "image" ? imageMimes : audioMimes;
  return mimes.includes(baseMime(file.type)) && file.size > 0 && file.size <= (type === "image" ? 20 : 25) * 1024 * 1024;
}
export function timeLabel(seconds: number) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}
async function durationOf(file: Blob) {
  const url = URL.createObjectURL(file);
  const audio = new Audio();
  try {
    return await new Promise<number>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Audio metadata unavailable")), 8000);
      const finish = () => { window.clearTimeout(timer); resolve(audio.duration); };
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration)) finish();
        else audio.currentTime = recordingLimit + 2;
      };
      audio.ondurationchange = () => { if (Number.isFinite(audio.duration) && audio.duration > 0) finish(); };
      audio.onerror = () => { window.clearTimeout(timer); reject(new Error("Invalid audio")); };
      audio.preload = "metadata";
      audio.src = url;
    });
  } finally { audio.removeAttribute("src"); audio.load(); URL.revokeObjectURL(url); }
}
export async function thumbnailOf(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image rendering unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Thumbnail unavailable")), "image/webp", 0.82));
  } finally { URL.revokeObjectURL(url); }
}
export async function prepareFile(file: File, type: "image" | "audio", knownDuration?: number): Promise<Attachment> {
  if (!supportedFile(file, type)) throw new Error("Unsupported file");
  const duration = type === "audio" ? knownDuration ?? await durationOf(file) : undefined;
  if (duration !== undefined && (duration <= 0 || duration > recordingLimit + 0.25)) throw new Error("Recording exceeds the limit");
  return { id: crypto.randomUUID(), type, file, name: file.name, size: file.size, mime: file.type,
    duration, thumbnail: type === "image" ? await thumbnailOf(file) : undefined };
}
