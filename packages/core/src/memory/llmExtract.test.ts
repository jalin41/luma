import { describe, it, expect } from "vitest";
import {
  buildMemoryExtractionSystemPrompt,
  buildMemoryExtractionUserMessage,
  parseMemoryCandidates,
} from "./llmExtract.js";

describe("parseMemoryCandidates", () => {
  it("解析纯 JSON 数组", () => {
    const r = parseMemoryCandidates(
      '[{"content":"用户叫小明","importance":80},{"content":"用户喜欢喝美式咖啡","importance":55}]',
    );
    expect(r).toHaveLength(2);
    expect(r![0]).toEqual({ content: "用户叫小明", importance: 80, source: "conversation" });
  });

  it("解析带代码围栏与前后解释的输出", () => {
    const r = parseMemoryCandidates(
      '好的，结果如下：\n```json\n[{"content":"用户养了一只叫咪咪的猫","importance":70,"emotion":"happy"}]\n```',
    );
    expect(r).toHaveLength(1);
    expect(r![0]).toMatchObject({
      content: "用户养了一只叫咪咪的猫",
      importance: 70,
      emotion: "happy",
    });
  });

  it("合法但空的数组返回 []", () => {
    expect(parseMemoryCandidates("[]")).toEqual([]);
  });

  it("无法解析时返回 null", () => {
    expect(parseMemoryCandidates("嗯……没有什么要记的")).toBeNull();
    expect(parseMemoryCandidates("")).toBeNull();
    expect(parseMemoryCandidates('[{"content":')).toBeNull();
  });

  it("过滤无效条目、裁剪重要度并去重", () => {
    const r = parseMemoryCandidates(
      '[{"content":"用户叫小明","importance":999},{"content":"用户叫小明","importance":50},{"content":" ","importance":10},{"content":"用户喜欢猫","importance":"high"},{"content":"用户喜欢猫","importance":30}]',
    );
    expect(r).toHaveLength(2);
    expect(r![0]).toMatchObject({ content: "用户叫小明", importance: 100 });
    expect(r![1]).toMatchObject({ content: "用户喜欢猫", importance: 60 });
  });

  it("提示词包含只输出 JSON 与中文规则", () => {
    expect(buildMemoryExtractionSystemPrompt()).toContain("只输出 JSON 数组");
    expect(buildMemoryExtractionSystemPrompt()).toContain("中文第三人称");
    const msg = buildMemoryExtractionUserMessage({ userText: "我叫小明", petReply: "你好小明" });
    expect(msg).toContain("用户说：我叫小明");
    expect(msg).toContain("宠物回复：你好小明");
  });
});
