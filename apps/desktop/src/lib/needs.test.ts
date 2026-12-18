import { describe, it, expect } from "vitest";
import {
  NEED_HINT_THRESHOLD,
  cleanNeeds,
  decayNeeds,
  feedNeeds,
  needHintFor,
  type NeedsSnapshot,
} from "./needs.js";

const base: NeedsSnapshot = { hunger: 60, clean: 60, lastTickAt: "2026-06-01T00:00:00.000Z" };

describe("needs helpers", () => {
  it("随时间衰减，并按 24 小时封顶", () => {
    const after5h = decayNeeds(base, "2026-06-01T05:00:00.000Z");
    expect(after5h.hunger).toBe(40); // 60 - 4*5
    expect(after5h.clean).toBe(48); // 60 - 2.5*5 取整 48
    const days = decayNeeds(base, "2026-06-05T00:00:00.000Z");
    expect(days.hunger).toBe(0); // 最多只算 24h：60-96 -> 0
    expect(days.clean).toBe(0); // 60-60 -> 0
  });

  it("时间倒退或非法时不衰减", () => {
    expect(decayNeeds(base, "2026-05-31T00:00:00.000Z").hunger).toBe(60);
  });

  it("喂食恢复饱食度并封顶 100", () => {
    const fed = feedNeeds({ ...base, hunger: 90 }, "2026-06-01T00:00:00.000Z");
    expect(fed.hunger).toBe(100);
    const fedLow = feedNeeds({ ...base, hunger: 20 }, "2026-06-01T00:00:00.000Z");
    expect(fedLow.hunger).toBe(48);
  });

  it("清洁恢复清洁度", () => {
    const cleaned = cleanNeeds({ ...base, clean: 20 }, "2026-06-01T00:00:00.000Z");
    expect(cleaned.clean).toBe(50);
  });

  it("低需求时给出温和文字提示，正常时不打扰", () => {
    expect(needHintFor(80, 80)).toBeNull();
    const hungry = needHintFor(NEED_HINT_THRESHOLD - 1, 80);
    expect(hungry?.kind).toBe("hungry");
    expect(hungry?.text).toContain("饿");
    const dirty = needHintFor(80, NEED_HINT_THRESHOLD - 1);
    expect(dirty?.kind).toBe("dirty");
    expect(dirty?.text).toContain("澡");
  });
});
