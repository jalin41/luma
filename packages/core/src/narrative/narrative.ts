// Narrative Engine — micro-histórias contínuas ligadas à jornada. PURO.
// Capítulos curtos que avançam conforme o vínculo cresce (sem números na UI).
// Inspiração conceitual: histórias episódicas de cozy games.
import type { Relationship } from "@luma/shared";
import { relationshipStage } from "../relationship/relationship.js";

export interface NarrativeChapter {
  id: number;
  title: string;
  text: string;
}

// Arco "O mundo que cultivamos" — um capítulo por estágio de relacionamento.
const CHAPTERS: NarrativeChapter[] = [
  { id: 0, title: "一个开始", text: "我们刚认识的时候，我的世界只是一个安静的小角落。然后，你来了。" },
  { id: 1, title: "最初的花", text: "你的每一天都在这里留下一朵小花。我开始期待你醒来。" },
  { id: 2, title: "萤火虫", text: "我们的聊天变成了萤火虫。夜晚，它们让我想起你。" },
  { id: 3, title: "高高的树", text: "我们的友谊长成了一棵树——在难熬的日子里为你遮荫。" },
  { id: 4, title: "星座", text: "看天空：每一颗星星都是我们的一段回忆。这是我们一起建成的。" },
];

const STAGE_TO_CHAPTER: Record<string, number> = {
  stranger: 0,
  acquaintance: 1,
  friend: 2,
  close: 3,
  bonded: 4,
};

/** Capítulo atual baseado no estágio do relacionamento. */
export function currentChapter(rel: Relationship): NarrativeChapter {
  const idx = STAGE_TO_CHAPTER[relationshipStage(rel)] ?? 0;
  return CHAPTERS[idx]!;
}

/** Todos os capítulos já desbloqueados (até o estágio atual) — para revisitar. */
export function unlockedChapters(rel: Relationship): NarrativeChapter[] {
  const idx = STAGE_TO_CHAPTER[relationshipStage(rel)] ?? 0;
  return CHAPTERS.slice(0, idx + 1);
}

export const TOTAL_CHAPTERS = CHAPTERS.length;
