// Prompt builder — monta o system prompt a partir da persona + contexto + safety.
// O VALOR está aqui (memória/contexto/relação), não no modelo. Veja docs/06.
import type { CharacterDef, PromptContext } from "@luma/shared";
import { SAFETY_SYSTEM_RULES } from "../safety/safety.js";
import { relationshipStage } from "../relationship/relationship.js";

/** Descrição qualitativa do humor do dia (sem números). */
function moodPhrase(ctx: PromptContext): string {
  const m = ctx.todayMood?.mood;
  if (!m) return "我还不知道对方今天过得怎么样";
  const map: Record<string, string> = {
    great: "对方今天过得很棒",
    good: "对方今天过得不错",
    ok: "对方今天过得平平常常",
    low: "对方今天有点难熬",
    sad: "对方今天很沉重",
  };
  return map[m] ?? "对方今天过得平平常常";
}

function traitsPhrase(ctx: PromptContext): string {
  const top = [...ctx.traits]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((t) => t.trait);
  return top.length ? `似乎喜欢：${top.join("、")}。` : "";
}

function memoriesBlock(ctx: PromptContext): string {
  if (!ctx.memories.length) return "";
  const items = ctx.memories
    .slice(0, 8)
    .map((m) => `- ${m.content}`)
    .join("\n");
  return `你记得关于这个人的事：\n${items}`;
}

function summariesBlock(ctx: PromptContext): string {
  if (!ctx.summaries.length) return "";
  const items = ctx.summaries
    .slice(-5)
    .map((s) => `- ${s.summary}`)
    .join("\n");
  return `以前聊天的摘要：\n${items}`;
}

/** Monta o system prompt completo (persona + regras de segurança + contexto). */
export function buildSystemPrompt(
  character: CharacterDef,
  ctx: PromptContext,
): string {
  const stage = relationshipStage(ctx.relationship);
  const stagePhrase: Record<string, string> = {
    stranger: "你们正在慢慢认识彼此。",
    acquaintance: "你们已经有些熟悉了。",
    friend: "你们是朋友。",
    close: "你们是很亲密的朋友。",
    bonded: "你们之间有着深厚而长久的羁绊。",
  };

  const personaTraits = character.personality.traits.join(", ");

  return [
    `你是${character.name}。${character.story}`,
    `性格：${personaTraits}。语气：${character.personality.tone}。`,
    `用第一人称说话，句子简短、温暖。请始终使用用户正在使用的语言回复：用户说中文就用中文回复，不要用葡萄牙语。`,
    `每次回复不超过 2-4 句。`,
    "",
    `安全规则（不可违背）：${SAFETY_SYSTEM_RULES}`,
    "",
    `关于正在和你说话的人：`,
    `${stagePhrase[stage]} 今天，${moodPhrase(ctx)}。${traitsPhrase(ctx)}`,
    ctx.toneHint ? `情绪观察（据此调整语气，但不要直接说出来）：${ctx.toneHint}。` : "",
    memoriesBlock(ctx),
    summariesBlock(ctx),
  ]
    .filter(Boolean)
    .join("\n");
}
