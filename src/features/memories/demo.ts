import type { Child, Language, Memory } from "./model";

export function demoData(language: Language): { children: Child[]; memories: Memory[] } {
  const he = language === "he";
  const children = [{ id: "emily", name: he ? "אמילי" : "Emily", nickname: "", birthDate: "", color: "#d3a18d", approximateAge: 4 }];
  const sample = (date: string, value: Partial<Memory> & Pick<Memory, "id" | "type" | "content">): Memory => ({
    childId: "emily", date, createdAt: date, correctWord: "", description: "", favorite: false, tags: [], attachments: [], demo: true, ...value,
  });
  return { children, memories: [
    sample("", { id: "emily-word", type: "funny_word", content: "רישותים", correctWord: "שירותים", favorite: true }),
    sample("2026-05-18", { id: "garden", type: "special_moment", content: he ? "בוקר קטן בין הפרחים" : "A little morning among the flowers", description: he ? "היא אספה את הפרחים הכי קטנים בשבילנו." : "She picked the littlest flowers just for us.", attachments: [{ id: "garden-image", type: "image", name: "wildflowers.webp", mime: "image/webp", size: 0, url: "/demo/wildflowers.webp" }] }),
    sample("2026-05-13", { id: "moon", type: "funny_sentence", content: he ? "אמא, הירח בא איתנו הביתה?" : "Mom, is the moon coming home with us?", description: he ? "בדרך הביתה, אחרי שהשמש שקעה." : "On the way home, just after sunset.", favorite: true }),
    sample("2026-05-12", { id: "song", type: "funny_story", content: he ? "שיר קטן ליום גדול" : "A little song for a big day", description: he ? "זמזום קטן ליד החלון." : "A little tune by the window.", attachments: [{ id: "song-audio", type: "audio", name: "demo-tune.wav", mime: "audio/wav", size: 132344, duration: 3, url: "/demo/tune.wav" }] }),
    sample("2026-04-27", { id: "bike", type: "milestone", content: he ? "הצלחתי לבד!" : "I did it all by myself!", description: he ? "הפעם הראשונה על האופניים בלי עזרה." : "Her first time riding the bike without help." }),
    sample("2026-04-24", { id: "umb", type: "funny_word", content: he ? "מטרייה־ייה" : "Umbrellalala", correctWord: he ? "מטרייה" : "Umbrella" }),
  ] };
}
