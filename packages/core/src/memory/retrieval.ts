// 记忆检索 — 按当前话题相关性 + 重要度×时间衰减 选记忆，并遵守字数预算。
// 纯本地、零依赖：中文用单字 + 二元字组，英文/数字用单词，适配中文聊天。
import type { Memory } from "@luma/shared";
import { relevanceScore } from "./tiers.js";

export interface QueryToken {
  text: string;
  weight: number;
}

/**
 * 把文本切成可比较的 token：英文/数字词（权重 2）、中文二元字组（权重 2）、
 * 单独的单个中文字（仅当整段只有一个字时才作为一个 token，权重 1）。
 * 用二元组而不是单字做中文匹配，可以避免“我/的/了”这类高频字造成假相关。
 */
export function tokenizeForMatch(text: string): QueryToken[] {
  const map = new Map<string, number>();
  const add = (t: string, w: number) => {
    if (!t) return;
    map.set(t, Math.max(map.get(t) ?? 0, w));
  };
  const lower = text.toLowerCase();
  for (const m of lower.matchAll(/[a-z0-9]{2,}/g)) add(m[0], 2);
  for (const seg of lower.matchAll(/[\u3400-\u9fff]+/g)) {
    const s = seg[0]!;
    if (s.length === 1) {
      add(s, 1);
      continue;
    }
    for (let i = 0; i < s.length - 1; i++) add(s.slice(i, i + 2), 2);
  }
  return [...map.entries()].map(([text, weight]) => ({ text, weight }));
}

/** 查询与某条记忆的加权重叠度（0..1） */
export function overlapScore(queryTokens: QueryToken[], content: string): number {
  if (!queryTokens.length) return 0;
  const contentTokens = new Set(tokenizeForMatch(content).map((t) => t.text));
  const lowerContent = content.toLowerCase();
  let total = 0;
  let hit = 0;
  for (const t of queryTokens) {
    total += t.weight;
    if (contentTokens.has(t.text)) {
      hit += t.weight;
    } else if ([...t.text].length === 1 && lowerContent.includes(t.text)) {
      // 单字查询（如“猫”）也能命中有多个字的记忆内容
      hit += t.weight;
    }
  }
  return total > 0 ? hit / total : 0;
}

export interface RecallOptions {
  limit?: number;
  maxChars?: number;
}

/**
 * 选出适合放进提示词的记忆：
 * - 与当前用户消息有话题重叠的加权大幅提升（避免被无关的高重要度旧记忆挤掉）
 * - 仍保留 重要度 × 时间衰减 作为基础分
 * - 最多 limit 条，总字数不超过 maxChars（第一条超预算也会保留，保证不返回空）
 */
export function recallForQuery(
  memories: Memory[],
  query: string,
  nowISO: string,
  opts: RecallOptions = {},
): Memory[] {
  const limit = opts.limit ?? 8;
  const maxChars = opts.maxChars ?? 1200;
  if (!memories.length) return [];
  const qTokens = tokenizeForMatch(query ?? "");
  const scored = memories.map((m) => {
    const base = relevanceScore(m, nowISO);
    const overlap = overlapScore(qTokens, `${m.content} ${m.emotion ?? ""}`);
    // 相关度加成要足够大：短期的相关记忆应能压过不相关的高重要度长期记忆
    const score = base * (1 + 8 * overlap) + overlap * 150;
    return { m, score, overlap };
  });
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.m.importance - a.m.importance ||
      b.m.createdAt.localeCompare(a.m.createdAt),
  );
  const picked: Memory[] = [];
  let chars = 0;
  for (const { m } of scored) {
    if (picked.length >= limit) break;
    if (chars + m.content.length > maxChars && picked.length > 0) continue;
    picked.push(m);
    chars += m.content.length;
  }
  return picked;
}
