// Memory store — fonte única de memórias (diário + conversas) + resumos de conversa.
// Persiste via kv em "luma.memories" e "luma.summaries.v1". Privacidade: tudo editável/apagável.
import { create } from "zustand";
import { diaryMemory } from "@luma/core";
import type { MemoryCandidate } from "@luma/core";
import type { ConversationSummary, Memory } from "@luma/shared";
import { kvGet, kvSet } from "../repositories";

const LS_KEY = "luma.memories";
const SUMMARIES_KEY = "luma.summaries.v1";
const MAX_MEMORIES = 500;
const MAX_SUMMARIES = 5;

function load(): Memory[] {
  try {
    const raw = kvGet(LS_KEY);
    if (raw) return JSON.parse(raw) as Memory[];
  } catch {
    /* ignore */
  }
  return [];
}

function loadSummaries(): ConversationSummary[] {
  try {
    const raw = kvGet(SUMMARIES_KEY);
    if (raw) {
      const list = JSON.parse(raw) as ConversationSummary[];
      return Array.isArray(list) ? list : [];
    }
  } catch {
    /* ignore */
  }
  return [];
}

function persist(list: Memory[]) {
  try {
    kvSet(LS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function persistSummaries(list: ConversationSummary[]) {
  try {
    kvSet(SUMMARIES_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function normalizeContent(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s，。、,.!?！？；;：:"'“”‘’()（）]/g, "");
}

/** 是否与已有记忆重复（fuzzy=true 时，包含关系也算重复） */
function isDuplicate(list: Memory[], content: string, fuzzy = true): boolean {
  const n = normalizeContent(content);
  if (!n) return true;
  return list.some((m) => {
    const e = normalizeContent(m.content);
    if (e === n) return true;
    if (!fuzzy) return false;
    return n.length >= 4 && e.length >= 4 && (e.includes(n) || n.includes(e));
  });
}

/** 超过上限时，保留手动/日记类记忆，按重要度优先保留对话记忆 */
function capMemories(list: Memory[]): Memory[] {
  if (list.length <= MAX_MEMORIES) return list;
  const others = list.filter((m) => m.source !== "conversation");
  const budget = Math.max(0, MAX_MEMORIES - others.length);
  const conversation = list
    .filter((m) => m.source === "conversation")
    .sort((a, b) => b.importance - a.importance || b.createdAt.localeCompare(a.createdAt))
    .slice(0, budget);
  const keepIds = new Set(conversation.map((m) => m.id));
  return list.filter((m) => m.source !== "conversation" || keepIds.has(m.id));
}

interface MemoryStore {
  memories: Memory[];
  summaries: ConversationSummary[];
  /** adiciona uma memória pronta (ignora duplicadas) */
  add: (m: Memory) => void;
  /** adiciona candidatos extraídos (LLM ou regras), pulando duplicadas; retorna quantas entraram */
  addCandidates: (candidates: MemoryCandidate[]) => number;
  /** 手动添加一条长期记忆（用户主动“记住”） */
  addManual: (text: string) => Memory | null;
  /** 追加一条对话摘要（只保留最近 MAX_SUMMARIES 条） */
  addSummary: (summary: string, coversUntil: string) => void;
  clearSummaries: () => void;
  /** registra uma entrada de diário (vira memória source='manual') */
  addDiary: (text: string, emotion?: string) => Memory | null;
  /** apaga uma memória (privacidade) */
  remove: (id: string) => void;
  /** entradas de diário, mais recentes primeiro */
  diaryEntries: () => Memory[];
}

export const useMemoryStore = create<MemoryStore>((set, get) => {
  const commit = (next: Memory[]) => {
    const capped = capMemories(next);
    persist(capped);
    set({ memories: capped });
  };

  const commitSummaries = (next: ConversationSummary[]) => {
    const trimmed = next.slice(-MAX_SUMMARIES);
    persistSummaries(trimmed);
    set({ summaries: trimmed });
  };

  return {
    memories: load(),
    summaries: loadSummaries(),

    add: (m) => {
      if (isDuplicate(get().memories, m.content)) return;
      commit([...get().memories, m]);
    },

    addCandidates: (candidates) => {
      let list = get().memories;
      let added = 0;
      for (const c of candidates) {
        const content = c.content.trim();
        if (content.length < 2) continue;
        if (isDuplicate(list, content)) continue;
        const mem: Memory = {
          id: `m-${Date.now()}-${added}-${Math.random().toString(36).slice(2, 6)}`,
          userId: "local",
          content,
          importance: Math.max(0, Math.min(100, Math.round(c.importance))),
          source: c.source ?? "conversation",
          createdAt: new Date().toISOString(),
          ...(c.emotion !== undefined ? { emotion: c.emotion } : {}),
        };
        list = [...list, mem];
        added++;
      }
      if (added > 0) commit(list);
      return added;
    },

    addManual: (text) => {
      const content = text.trim();
      if (content.length < 2) return null;
      if (isDuplicate(get().memories, content, false)) return null;
      const mem: Memory = {
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: "local",
        content,
        importance: 85,
        source: "manual",
        createdAt: new Date().toISOString(),
      };
      commit([...get().memories, mem]);
      return mem;
    },

    addSummary: (summary, coversUntil) => {
      const text = summary.trim();
      if (!text) return;
      const entry: ConversationSummary = {
        id: `s-${Date.now()}`,
        summary: text,
        coversUntil,
      };
      commitSummaries([...get().summaries, entry]);
    },

    clearSummaries: () => commitSummaries([]),

    addDiary: (text, emotion) => {
      const cand = diaryMemory(text, emotion !== undefined ? { emotion } : {});
      if (!cand) return null;
      if (isDuplicate(get().memories, cand.content, false)) return null;
      const mem: Memory = {
        id: `d-${Date.now()}`,
        userId: "local",
        content: cand.content,
        importance: Math.round(cand.importance),
        source: cand.source,
        createdAt: new Date().toISOString(),
        ...(cand.emotion !== undefined ? { emotion: cand.emotion } : {}),
      };
      commit([...get().memories, mem]);
      return mem;
    },

    remove: (id) => {
      commit(get().memories.filter((m) => m.id !== id));
    },

    diaryEntries: () =>
      [...get().memories]
        .filter((m) => m.source === "manual")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
});
