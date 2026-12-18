import { describe, it, expect } from "vitest";
import { MockProvider } from "./mockProvider.js";
import { talkToPet } from "./chatService.js";
import { buildSystemPrompt } from "./prompt.js";
import type { PromptContext, Relationship, CharacterDef } from "@luma/shared";

// Personagem mínimo de teste (evita acoplar core a @luma/characters).
const character: CharacterDef = {
  id: "test", name: "Tiko", species: "estrelinha", category: "star",
  rarity: "common", biome: "ceu", archetype: "a guardiã gentil",
  personality: { traits: ["gentil", "calmo"], tone: "macio e sereno", energy: "calm" },
  story: "Tiko brilha junto de você.",
  phrases: { greeting: ["Oi"], idle: ["..."], happy: [":)"], sleepy: ["zzz"], missedYou: ["Que bom te ver de novo."], encourage: ["Bebe água?"] },
  emotions: ["happy", "calm"],
  preferences: { likes: ["noite"], dislikes: ["pressa"] },
  animations: { idle: "i", happy: "h", sleep: "s", curious: "c", comfort: "co" },
  evolution: { stages: [{ id: 0, name: "Faísca", visual: "v" }], triggers: [] },
};

const relationship: Relationship = {
  id: "r1", userId: "u1", characterId: "c1",
  friendship: 40, trust: 30, familiarity: 35,
  sharedMemories: 2, sharedAdventures: 1,
  firstMetAt: "2026-01-01T00:00:00Z", totalTimeSeconds: 3600,
};

const baseCtx: PromptContext = {
  profile: { userId: "u1", favoriteActivity: "desenhar" },
  traits: [{ trait: "creative", weight: 0.8 }, { trait: "calm", weight: 0.5 }],
  todayMood: { date: "2026-05-29", mood: "low" },
  relationship,
  memories: [
    { id: "m1", userId: "u1", content: "Adora desenhar à noite", importance: 70, source: "conversation", createdAt: "2026-05-01T00:00:00Z" },
  ],
  recentTurns: [],
  summaries: [],
  safetyFlags: [],
};

describe("buildSystemPrompt", () => {
  it("inclui persona, regras de segurança e memórias", () => {
    const p = buildSystemPrompt(character, baseCtx);
    expect(p).toContain(character.name);
    expect(p.toLowerCase()).toContain("绝不诊断");
    expect(p).toContain("Adora desenhar à noite");
  });

  it("reflete o humor do dia sem números", () => {
    const p = buildSystemPrompt(character, baseCtx);
    expect(p).toContain("难熬");
    expect(p).not.toMatch(/\bmood\b.*\d/);
  });

  it("inclui resumos de conversas antigas", () => {
    const ctx = {
      ...baseCtx,
      summaries: [
        { id: "s1", summary: "用户之前提到喜欢喝美式咖啡", coversUntil: "2026-06-01T00:00:00Z" },
      ],
    };
    const p = buildSystemPrompt(character, ctx);
    expect(p).toContain("以前聊天的摘要");
    expect(p).toContain("用户之前提到喜欢喝美式咖啡");
  });
});

describe("talkToPet (fluxo com Safety)", () => {
  const provider = new MockProvider();

  it("responde a uma saudação", async () => {
    const r = await talkToPet({
      character, context: baseCtx, history: [],
      userMessage: "oi!", provider,
    });
    expect(r.reply.length).toBeGreaterThan(0);
  });

  it("em sinal de crise, oferece recursos reais", async () => {
    const r = await talkToPet({
      character, context: baseCtx, history: [],
      userMessage: "não quero mais viver", provider,
    });
    expect(r.offeredResources).toBe(true);
    expect(r.reply.toLowerCase()).toContain("支持服务");
  });

  it("conversa normal não oferece recursos", async () => {
    const r = await talkToPet({
      character, context: baseCtx, history: [],
      userMessage: "hoje foi um dia bom", provider,
    });
    expect(r.offeredResources).toBe(false);
  });

  it("streaming: repassa parciais acumulados e devolve texto final", async () => {
    const parts: string[] = [];
    const streamProvider = {
      id: "mock" as const,
      isAvailable: async () => true,
      generate: async () => ({ text: "unused" }),
      async *stream() {
        yield "你";
        yield "好";
        yield "呀";
      },
    };
    const r = await talkToPet({
      character,
      context: baseCtx,
      history: [],
      userMessage: "你好",
      provider: streamProvider,
      onPartial: (p) => parts.push(p),
    });
    expect(parts).toEqual(["你", "你好", "你好呀"]);
    expect(r.reply).toBe("你好呀");
    expect(r.error).toBeUndefined();
  });
});
