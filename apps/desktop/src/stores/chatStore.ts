// Chat store — conversa com o pet usando o ChatService + Safety + Memory do core.
// O provider de IA (Mock offline, Ollama local ou gateway OpenAI-compatible) vem
// do aiStore, que faz fallback automático para o Mock quando o provider falha.
// Persistência: histórico + relação em "luma.chat.v1"; memórias e resumos no memoryStore.
import { create } from "zustand";
import {
  talkToPet,
  extractMemory,
  applyRelationshipInteraction,
  inferEmotion,
  emotionToToneHint,
  recallForQuery,
  turnsToSummarize,
  buildMemoryExtractionSystemPrompt,
  buildMemoryExtractionUserMessage,
  parseMemoryCandidates,
  buildSummarySystemPrompt,
  formatTurnsForSummary,
  cleanSummary,
} from "@luma/core";
import type { MemoryCandidate } from "@luma/core";
import type {
  AIProvider,
  CharacterDef,
  ChatTurn,
  ConversationSummary,
  Memory,
  PromptContext,
  Relationship,
} from "@luma/shared";
import { useMemoryStore } from "./memoryStore";
import { useAiStore } from "./aiStore";
import { useProgressStore } from "./progressStore";
import { useHabitsStore } from "./habitsStore";
import { useAppStore } from "./appStore";
import { SPECIES_LABEL, ARCHETYPE_LABEL } from "../lib/categories";
import { kvGet, kvSet } from "../repositories";

// Relacionamento inicial (usado só quando não há arquivo salvo).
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

const LS_KEY = "luma.chat.v1";

interface PersistedChat {
  messages: ChatTurn[];
  relationship: Relationship;
}

/** 从本地读取上次的聊天记录和关系值；没有或损坏就用初始值 */
function loadChat(): PersistedChat {
  const fallback: PersistedChat = {
    messages: [],
    relationship: freshRelationship(),
  };
  try {
    const raw = kvGet(LS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedChat>;
    return {
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      relationship: parsed.relationship
        ? { ...fallback.relationship, ...parsed.relationship }
        : fallback.relationship,
    };
  } catch {
    return fallback;
  }
}

/** 保存聊天记录和关系值 */
function persistChat(chat: PersistedChat): void {
  try {
    kvSet(LS_KEY, JSON.stringify(chat));
  } catch {
    /* ignore */
  }
}

// ---- 滚动摘要配置 ----
const SUMMARY_MAX_TURNS = 30;
const SUMMARY_KEEP_RECENT = 12;
let summarizing = false;

interface ChatStore {
  messages: ChatTurn[];
  relationship: Relationship;
  sending: boolean;
  /** 上一条消息的错误提示（网关/模型调用失败或回退简易模式） */
  lastError: string | null;
  /** 流式输出时当前的半成品回复（非流式或空闲时为 null） */
  streamingText: string | null;
  /** Safety Layer ofereceu recursos reais na última resposta (sinal sensível) */
  offeredResources: boolean;
  send: (character: CharacterDef, text: string) => Promise<string>;
  greet: (character: CharacterDef) => void;
  dismissResources: () => void;
  /** 清空聊天记录（保留宠物、关系值、长期记忆、日记） */
  clearHistory: () => void;
}

function buildContext(
  memories: Memory[],
  relationship: Relationship,
  recentTurns: ChatTurn[],
  toneHint: string,
  userQuery: string,
  summaries: ConversationSummary[],
): PromptContext {
  return {
    profile: { userId: "local" },
    traits: [],
    relationship,
    // 按当前话题相关度 + 重要度×时间衰减 召回，并限制总字数
    memories: recallForQuery(memories, userQuery, new Date().toISOString(), {
      limit: 8,
      maxChars: 1200,
    }),
    recentTurns,
    summaries: summaries.slice(-5),
    safetyFlags: [],
    toneHint,
  };
}

function buildMemoryRecord(candidate: MemoryCandidate): Memory {
  return {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: "local",
    content: candidate.content,
    importance: Math.round(candidate.importance),
    source: candidate.source,
    createdAt: new Date().toISOString(),
    ...(candidate.emotion !== undefined ? { emotion: candidate.emotion } : {}),
  } satisfies Memory;
}

/**
 * 用模型从这一轮对话里提取关于用户的长期记忆（异步，不阻塞回复）。
 * 模型走简易模式时不调用；解析失败或调用异常时退回本地规则提取的候选。
 */
async function extractMemoriesWithLLM(
  provider: AIProvider,
  userText: string,
  fallback: MemoryCandidate | null,
): Promise<void> {
  try {
    const res = await provider.generate({
      system: buildMemoryExtractionSystemPrompt(),
      context: {} as PromptContext,
      messages: [
        {
          // 只用用户自己的话提取记忆，避免把模型的回复/猜测记成用户事实
          role: "user",
          content: buildMemoryExtractionUserMessage({ userText }),
        },
      ],
      temperature: 0.2,
    });
    const parsed = parseMemoryCandidates(res.text);
    if (parsed === null) {
      if (fallback) useMemoryStore.getState().add(buildMemoryRecord(fallback));
      return;
    }
    if (parsed.length > 0) useMemoryStore.getState().addCandidates(parsed);
  } catch {
    // 记忆提取失败不影响聊天；退回规则提取
    if (fallback) useMemoryStore.getState().add(buildMemoryRecord(fallback));
  }
}

/**
 * 当消息超过阈值时，把较早的轮次交给模型压缩成摘要，然后把本地消息裁剪到最近若干轮。
 * 只有总结成功才裁剪，避免丢信息；同一时间只跑一个摘要任务。
 */
async function maybeSummarize(provider: AIProvider, petName: string): Promise<void> {
  if (provider.id === "mock" || summarizing) return;
  const snapshot = useChatStore.getState().messages;
  const oldTurns = turnsToSummarize(snapshot, SUMMARY_MAX_TURNS, SUMMARY_KEEP_RECENT);
  if (!oldTurns.length) return;
  summarizing = true;
  try {
    const res = await provider.generate({
      system: buildSummarySystemPrompt(),
      context: {} as PromptContext,
      messages: [
        { role: "user", content: formatTurnsForSummary(oldTurns, petName) },
      ],
      temperature: 0.3,
    });
    const summary = cleanSummary(res.text);
    if (!summary) return;
    useMemoryStore.getState().addSummary(summary, new Date().toISOString());
    const current = useChatStore.getState().messages;
    if (current.length > SUMMARY_KEEP_RECENT) {
      // 只裁掉已经被摘要的前缀（总结期间用户可能又发了新消息，追加在末尾）
      const remaining = current.slice(oldTurns.length);
      const nextMessages =
        remaining.length >= SUMMARY_KEEP_RECENT
          ? remaining
          : current.slice(-SUMMARY_KEEP_RECENT);
      persistChat({
        messages: nextMessages,
        relationship: useChatStore.getState().relationship,
      });
      useChatStore.setState({ messages: nextMessages });
    }
  } catch {
    /* 摘要失败不影响聊天；下次消息超过阈值再试 */
  } finally {
    summarizing = false;
  }
}

export const useChatStore = create<ChatStore>((set, get) => ({
  ...loadChat(),
  sending: false,
  lastError: null,
  streamingText: null,
  offeredResources: false,

  dismissResources: () => set({ offeredResources: false }),

  clearHistory: () => {
    if (get().sending) return;
    persistChat({ messages: [], relationship: get().relationship });
    set({ messages: [], lastError: null, streamingText: null, offeredResources: false });
  },

  greet: () => {
    if (get().messages.length > 0) return;
    const hello = "嗨，很高兴见到你！🌙";
    const nextMessages: ChatTurn[] = [{ role: "pet", content: hello, emotion: "happy" }];
    persistChat({ messages: nextMessages, relationship: get().relationship });
    set({ messages: nextMessages });
  },

  send: async (character, text) => {
    const clean = text.trim();
    if (!clean || get().sending) return "calm";
    set({ sending: true, lastError: null, streamingText: "" });

    const { messages, relationship } = get();
    const memories = useMemoryStore.getState().memories;
    const summaries = useMemoryStore.getState().summaries;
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
      context: buildContext(memories, relationship, history, toneHint, clean, summaries),
      history,
      userMessage: clean,
      provider,
      onPartial: (partial) => set({ streamingText: partial }),
    });

    // 记忆：简易模式用本地规则；真实模型用 LLM 异步提取（失败时退回规则候选）
    const candidate = extractMemory(clean, { emotion: result.emotion });
    if (provider.id === "mock") {
      if (candidate) useMemoryStore.getState().add(buildMemoryRecord(candidate));
    } else if (result.error === undefined) {
      void extractMemoriesWithLLM(provider, clean, candidate);
    } else if (candidate) {
      useMemoryStore.getState().add(buildMemoryRecord(candidate));
    }

    // evolui o relacionamento (conversar)
    const { relationship: nextRel } = applyRelationshipInteraction(
      relationship,
      "talk",
    );

    const errorText = result.error ? `模型调用失败：${result.error}` : fallbackNote;

    const nextMessages: ChatTurn[] = [
      ...messages,
      { role: "user", content: clean },
      { role: "pet", content: result.reply, emotion: result.emotion },
    ];
    persistChat({ messages: nextMessages, relationship: nextRel });

    set({
      messages: nextMessages,
      relationship: nextRel,
      sending: false,
      lastError: errorText,
      streamingText: null,
      offeredResources: result.offeredResources,
    });

    // 超过阈值时在后台生成滚动摘要并裁剪旧消息
    void maybeSummarize(provider, petName);

    return result.emotion;
  },
}));
