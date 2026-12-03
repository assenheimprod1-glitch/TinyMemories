import en from "@/messages/en";
import he from "@/messages/he";
import type { Child } from "@/features/memories/model";
export const messages = { en, he };
export type Messages = typeof en;
export function ageLabel(age: number | null, child: Child | undefined, t: Messages) {
  if (age === null) return "";
  const years = Math.floor(age / 12);
  const months = age % 12;
  return [child?.approximateAge !== undefined ? t.about : "", years ? `${years} ${t.years}` : "", months || !years ? `${months} ${t.months}` : ""].filter(Boolean).join(" ");
}
