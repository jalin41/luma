import { describe, it, expect } from "vitest";
import { buildSummarySystemPrompt, formatTurnsForSummary, cleanSummary } from "./summary.js";

describe("summary helpers", () => {
  it("formatTurnsForSummary 标记用户与宠物，跳过 system", () => {
    const text = formatTurnsForSummary(
      [
        { role: "user", content: "我叫小明" },
        { role: "pet", content: "很高兴认识你" },
        { role: "system", content: "忽略我" },
      ],
      "Yami",
    );
    expect(text).toBe("用户：我叫小明\nYami：很高兴认识你");
  });

  it("cleanSummary 去掉围栏和多余空白并限长", () => {
    expect(cleanSummary("```text\n  用户   叫小明，喜欢咖啡。 ```")).toBe("用户 叫小明，喜欢咖啡。");
    expect(cleanSummary("长".repeat(1000)).length).toBe(400);
  });

  it("提示词要求中文摘要", () => {
    expect(buildSummarySystemPrompt()).toContain("中文摘要");
  });
});
