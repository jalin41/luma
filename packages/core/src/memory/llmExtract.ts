// LLM 记忆提取 — 让模型从一轮对话里提取值得长期记住的关于用户的事实。
// 纯函数：构造提示词 + 稳健解析 JSON。真正调用 provider 在应用层（chatStore）完成。
import type { MemorySource } from "@luma/shared";
import type { MemoryCandidate } from "./memory.js";

export interface MemoryExtractionInput {
  userText: string;
  petReply?: string;
}

/** 记忆提取用的 system prompt（要求只输出 JSON 数组） */
export function buildMemoryExtractionSystemPrompt(): string {
  return [
    "你是一个记忆整理助手。你的任务是从用户和宠物的一轮对话中，提取值得长期记住的、关于用户的事实、偏好、重要事件或约定。",
    "规则：",
    "1. 只记录用户明确表达或可以直接确认的信息，不要猜测。",
    "2. 每条记忆用简洁的中文第三人称陈述，例如“用户叫小明”“用户喜欢喝美式咖啡”“用户养了一只叫咪咪的猫”。",
    "3. 不要记录宠物说的话、寒暄、临时情绪或一次性的闲聊。",
    "4. importance 为 0-100 的整数：身份、长期偏好、重要事件 60-90，普通偏好 40-65。",
    "5. emotion 可选，仅在情绪明显时填写（happy/comfort/calm 等英文词）。",
    '6. 只输出 JSON 数组，不要输出任何解释或 Markdown 代码块；没有值得记的内容时输出 []。格式示例：[{"content":"用户叫小明","importance":80}]',
  ].join("\n");
}

/** 把这一轮对话拼成给记忆提取模型的 user 消息 */
export function buildMemoryExtractionUserMessage(input: MemoryExtractionInput): string {
  const lines = [`用户说：${input.userText}`];
  if (input.petReply) lines.push(`宠物回复：${input.petReply}`);
  return lines.join("\n");
}

const EMOTIONS = new Set([
  "happy",
  "comfort",
  "calm",
  "curious",
  "excited",
  "sleepy",
  "sad",
]);

function stripFences(raw: string): string {
  return raw
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .trim();
}

/**
 * 解析模型返回的记忆 JSON。
 * 返回 null 表示无法解析（调用方可退回规则提取）；
 * 返回 [] 表示模型给出了合法数组但认为没有值得记住的内容。
 */
export function parseMemoryCandidates(
  raw: string,
  source: MemorySource = "conversation",
): MemoryCandidate[] | null {
  if (!raw || !raw.trim()) return null;
  let text = stripFences(raw);
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return null;
  text = text.slice(start, end + 1);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;

  const out: MemoryCandidate[] = [];
  const seen = new Set<string>();
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { content?: unknown; importance?: unknown; emotion?: unknown };
    if (typeof rec.content !== "string") continue;
    const content = rec.content.trim().slice(0, 200);
    if (content.length < 2) continue;
    const key = content.toLowerCase().replace(/\s+/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    let importance =
      typeof rec.importance === "number" && Number.isFinite(rec.importance)
        ? Math.round(rec.importance)
        : 60;
    importance = Math.max(0, Math.min(100, importance));
    const emotionRaw = typeof rec.emotion === "string" ? rec.emotion.trim().toLowerCase() : "";
    const emotion = EMOTIONS.has(emotionRaw) ? emotionRaw : undefined;
    out.push({
      content,
      importance,
      source,
      ...(emotion ? { emotion } : {}),
    });
    if (out.length >= 5) break;
  }
  return out;
}
