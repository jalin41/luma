// Chat store — conversa com o pet usando o ChatService + Safety + Memory do core.
// O provider de IA (Mock offline ou Ollama local) vem do aiStore, que faz
// fallback automático para o Mock se o Ollama não estiver disponível.
import { create } from "zustand";
import {
  talkToPet,
  extractMemory,
  applyRelationshipInteraction,
  inferEmotion,
  emotionToToneHint,
  recallRelevant,
} from "@luma/core";
import type {
  CharacterDef,
  ChatTurn,
  PromptContext,
  Memory,
  Relationship,
} from "@luma/shared";
import { useMemoryStore } from "./memoryStore";
import { useAiStore } from "./aiStore";
import { useProgressStore } from "./progressStore";
import { useHabitsStore } from "./habitsStore";
import { useAppStore } from "./appStore";
import { SPECIES_LABEL, ARCHETYPE_LABEL } from "../lib/categories";

// Relacionamento inicial em memória (persistência via repo entra depois).
function freshRelationship(): Relationship {
  return {
    id: "rel-active",
    userId: "local",
    characterId: "active",
    friendship: 5,
    trust: 5,
    familiarity: 5,
    sharedMemories: 0,
    sharedAdventures: 0,
    firstMetAt: new Date().toISOString(),
    totalTimeSeconds: 0,
  };
}

interface ChatStore {
  messages: ChatTurn[];
  relationship: Relationship;
  sending: boolean;
  /** 上一条消息的错误提示（网关/模型调用失败或回退简易模式） */
  lastError: string | null;
  /** Safety Layer ofereceu recursos reais na última resposta (sinal sensível) */
  offeredResources: boolean;
  send: (character: CharacterDef, text: string) => Promise<string>;
  greet: (character: CharacterDef) => void;
  dismissResources: () => void;
}

function buildContext(
  memories: Memory[],
  relationship: Relationship,
  recentTurns: ChatTurn[],
  toneHint: string,
): PromptContext {
  return {
    profile: { userId: "local" },
    traits: [],
    relationship,
    // recupera por relevância (decaimento) em vez de só importância (Memory v2)
    memories: recallRelevant(memories, new Date().toISOString(), 8),
    recentTurns,
    summaries: [],
    safetyFlags: [],
    toneHint,
  };
}

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  relationship: freshRelationship(),
  sending: false,
  lastError: null,
  offeredResources: false,

  dismissResources: () => set({ offeredResources: false }),

  greet: () => {
    if (get().messages.length > 0) return;
    const hello = "嗨，很高兴见到你！🌙";
    set({ messages: [{ role: "pet", content: hello, emotion: "happy" }] });
  },

  send: async (character, text) => {
    const clean = text.trim();
    if (!clean || get().sending) return "calm";
    set({ sending: true, lastError: null });

    const { messages, relationship } = get();
    const memories = useMemoryStore.getState().memories;
    const history = messages.slice(-12);
    const ai = useAiStore.getState();
    const provider = await ai.resolveProvider();
    const fallbackNote =
      ai.mode !== "mock" && provider.id === "mock"
        ? ai.mode === "gateway"
          ? "网关未配置好（缺少 Base URL 或模型名），本条使用了简易回复。请到「设置 → 宠物的智能 → 单位网关」填写并测试。"
          : "本地 Ollama 未连接，本条使用了简易回复。"
        : null;

    // Emotional Context Engine: infere o TOM a partir de sinais reais do app.
    const emotion = inferEmotion({
      streak: useProgressStore.getState().streak.current,
      habitsToday: useHabitsStore.getState().doneToday(),
      friendship: relationship.friendship,
      lastUserText: clean,
    });
    const toneHint = emotionToToneHint(emotion);

    // 用用户起的名字 + 中文物种/性格描述构造人设，避免模型自称图鉴原名或说葡语设定
    const petName = useAppStore.getState().petName.trim() || character.name;
    const speciesZh = SPECIES_LABEL[character.species] ?? character.species.replace(/-/g, " ");
    const archetypeZh = ARCHETYPE_LABEL[character.archetype] ?? character.archetype;
    const pet: CharacterDef = {
      ...character,
      name: petName,
      story: `你是一只${speciesZh}，${archetypeZh}。`,
    };

    const result = await talkToPet({
      character: pet,
      context: buildContext(memories, relationship, history, toneHint),
      history,
      userMessage: clean,
      provider,
    });

    // memória importante? grava no store compartilhado (alimenta o Mundo Espelho)
    const candidate = extractMemory(clean, { emotion: result.emotion });
    if (candidate) {
      useMemoryStore.getState().add({
        id: `m-${Date.now()}`,
        userId: "local",
        content: candidate.content,
        importance: candidate.importance,
        source: candidate.source,
        createdAt: new Date().toISOString(),
        ...(candidate.emotion !== undefined ? { emotion: candidate.emotion } : {}),
      } satisfies Memory);
    }

    // evolui o relacionamento (conversar)
    const { relationship: nextRel } = applyRelationshipInteraction(
      relationship,
      "talk",
    );

    const errorText = result.error ? `模型调用失败：${result.error}` : fallbackNote;

    set({
      messages: [
        ...messages,
        { role: "user", content: clean },
        { role: "pet", content: result.reply, emotion: result.emotion },
      ],
      relationship: nextRel,
      sending: false,
      lastError: errorText,
      offeredResources: result.offeredResources,
    });

    return result.emotion;
  },
}));
