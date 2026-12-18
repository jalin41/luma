import { describe, it, expect } from "vitest";
import { recallForQuery, tokenizeForMatch, overlapScore } from "./retrieval.js";
import type { Memory } from "@luma/shared";

function mem(
  id: string,
  content: string,
  importance = 60,
  createdAt = "2026-06-01T00:00:00Z",
  source: Memory["source"] = "conversation",
): Memory {
  return { id, userId: "u", content, importance, source, createdAt };
}

describe("recallForQuery", () => {
  const now = "2026-06-10T00:00:00Z";
  const memories = [
    mem("coffee", "用户喜欢喝美式咖啡", 50),
    mem("cat", "用户养了一只叫咪咪的猫", 50),
    mem("name", "用户叫小明", 90),
  ];

  it("按当前话题优先召回相关记忆，同时保留高重要度记忆", () => {
    const picked = recallForQuery(memories, "我喝什么咖啡好？", now);
    expect(picked[0]!.id).toBe("coffee");
    expect(picked.map((m) => m.id)).toContain("name");
  });

  it("不同话题命中不同记忆", () => {
    const picked = recallForQuery(memories, "我的猫叫什么名字", now);
    expect(picked[0]!.id).toBe("cat");
  });

  it("空查询退回按重要度与时间衰减排序", () => {
    const picked = recallForQuery(memories, "", now);
    expect(picked[0]!.id).toBe("name");
  });

  it("遵守条数与总字数预算", () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      mem(`m${i}`, `用户的一条比较长的记忆内容编号${i}`, 50),
    );
    const picked = recallForQuery(many, "记忆", now, { limit: 5, maxChars: 80 });
    expect(picked.length).toBeLessThanOrEqual(5);
    expect(picked.reduce((s, m) => s + m.content.length, 0)).toBeLessThanOrEqual(80);
  });

  it("单字中文查询也能命中", () => {
    expect(recallForQuery(memories, "猫", now)[0]!.id).toBe("cat");
  });

  it("空记忆列表返回空数组", () => {
    expect(recallForQuery([], "咖啡", now)).toEqual([]);
  });
});

describe("tokenizeForMatch / overlapScore", () => {
  it("中文切单字与二元组，英文切单词", () => {
    const tokens = tokenizeForMatch("喝咖啡 latte").map((t) => t.text);
    expect(tokens).toContain("咖啡");
    expect(tokens).toContain("latte");
  });

  it("相关文本重叠度高于无关文本", () => {
    const q = tokenizeForMatch("咖啡");
    expect(overlapScore(q, "用户喜欢喝美式咖啡")).toBeGreaterThan(
      overlapScore(q, "用户养了一只猫"),
    );
  });
});
