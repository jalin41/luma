// Sync store — orquestra a sincronização opcional (opt-in). Modo "local" (padrão)
// nunca contata a rede. Em "cloud"/"hybrid", envia os dados locais (memórias,
// hábitos, progresso) para a API e busca de volta. Persiste config via kv.
import { create } from "zustand";
import type { SyncMode, OutboxEntry, Syncable } from "@luma/shared";
import { makeOutboxEntry } from "@luma/core";
import { SyncClient } from "../lib/syncClient";
import { kvGet, kvSet } from "../repositories";
import { useMemoryStore, type RemoteMemoryRecord } from "./memoryStore";
import { useHabitsStore, type RemoteHabitLogRecord } from "./habitsStore";

const LS_KEY = "luma.sync";

export type SyncStatus = "idle" | "syncing" | "ok" | "offline" | "error";

interface Persisted {
  mode: SyncMode;
  baseUrl: string;
  /** token opcional (Bearer) quando o servidor usa LUMA_SYNC_TOKEN */
  token: string;
  /** marca d'água por entidade (último cursor recebido) */
  cursors: Record<string, number>;
  lastSyncAt: string | null;
}

const DEFAULTS: Persisted = {
  mode: "local",
  baseUrl: "http://localhost:4000",
  token: "",
  cursors: {},
  lastSyncAt: null,
};

function load(): Persisted {
  try {
    const raw = kvGet(LS_KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Persisted>) };
  } catch {
    /* ignore */
  }
  return DEFAULTS;
}

function persist(p: Persisted) {
  kvSet(LS_KEY, JSON.stringify(p));
}

interface SyncStore extends Persisted {
  status: SyncStatus;
  message: string;
  setMode: (mode: SyncMode) => void;
  setBaseUrl: (url: string) => void;
  setToken: (token: string) => void;
  /** sincroniza agora (push do que mudou + pull do que falta, aplicando no estado local). */
  syncNow: () => Promise<void>;
}

/** Coleta os dados locais sincronizáveis por entidade (com campos Syncable). */
function collectLocal(): Record<string, Syncable[]> {
  const memories = useMemoryStore.getState().memories.map((m) => ({
    ...m,
    updatedAt: m.createdAt,
    syncVersion: 1,
  })) as unknown as Syncable[];
  const habitLogs = useHabitsStore.getState().logs.map((l) => ({
    id: `${l.habitId}:${l.date}`,
    habitId: l.habitId,
    date: l.date,
    updatedAt: `${l.date}T00:00:00Z`,
    syncVersion: 1,
  })) as unknown as Syncable[];
  return { memories, habit_logs: habitLogs };
}

/** Aplica os registros recebidos do pull nos stores locais. */
function applyPulled(entity: string, records: Syncable[]): number {
  if (entity === "memories") {
    return useMemoryStore
      .getState()
      .mergeRemote(records as unknown as RemoteMemoryRecord[]);
  }
  if (entity === "habit_logs") {
    return useHabitsStore
      .getState()
      .mergeRemoteLogs(records as unknown as RemoteHabitLogRecord[]);
  }
  return 0;
}

export const useSyncStore = create<SyncStore>((set, get) => ({
  ...load(),
  status: "idle",
  message: "",

  setMode: (mode) => {
    const next = { ...get(), mode } as Persisted;
    persist(next);
    set({ mode });
  },

  setBaseUrl: (baseUrl) => {
    persist({ ...get(), baseUrl });
    set({ baseUrl });
  },

  setToken: (token) => {
    persist({ ...get(), token });
    set({ token });
  },

  syncNow: async () => {
    const { mode, baseUrl, token, cursors } = get();
    if (mode === "local") {
      set({ status: "idle", message: "本地模式 —— 同步已关闭。" });
      return;
    }
    set({ status: "syncing", message: "同步中……" });
    const client = new SyncClient(baseUrl, token);

    if (!(await client.health())) {
      set({ status: "offline", message: "同步服务器不可用，所有数据仍保存在本地。" });
      return;
    }

    try {
      const local = collectLocal();
      const newCursors = { ...cursors };
      let appliedCount = 0;

      for (const [entity, records] of Object.entries(local)) {
        // push: envia o estado local (compactado pelo servidor via versão)
        const changes: OutboxEntry[] = records
          .filter((r) => r && r.id)
          .map((r) => makeOutboxEntry(entity, r));
        if (changes.length) await client.push(entity, changes);

        // pull: busca o que há de novo desde o último cursor e aplica localmente
        const pulled = await client.pull(entity, newCursors[entity] ?? 0);
        const applied = applyPulled(entity, pulled.records);
        newCursors[entity] = Math.max(newCursors[entity] ?? 0, pulled.cursor);
        appliedCount += applied;
      }

      const lastSyncAt = new Date().toISOString();
      persist({ ...get(), cursors: newCursors, lastSyncAt });
      set({
        status: "ok",
        message:
          appliedCount > 0
            ? `同步成功，已应用 ${appliedCount} 条更新。✨`
            : "同步成功。✨",
        cursors: newCursors,
        lastSyncAt,
      });
    } catch (e) {
      set({ status: "error", message: `同步失败：${(e as Error).message}` });
    }
  },
}));
