// Habits store — hábitos do dia + fagulhas (moeda gentil). Persiste em localStorage.
import { create } from "zustand";
import {
  SEED_HABITS,
  completeHabit,
  habitProgress,
  doneCountToday,
} from "@luma/core";
import type { HabitLogEntry, HabitProgress } from "@luma/shared";
import { kvGet, kvSet } from "../repositories";

const LS_KEY = "luma.habits";
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

interface Persisted {
  logs: HabitLogEntry[];
  sparks: number;
}

function load(): Persisted {
  try {
    const raw = kvGet(LS_KEY);
    if (raw) return JSON.parse(raw) as Persisted;
  } catch {
    /* ignore */
  }
  return { logs: [], sparks: 0 };
}

function persist(p: Persisted) {
  kvSet(LS_KEY, JSON.stringify(p));
}

interface HabitsStore extends Persisted {
  progress: () => HabitProgress[];
  doneToday: () => number;
  /** conclui um hábito; retorna fagulhas ganhas (0 se já feito) */
  complete: (habitId: string) => number;
  /** adiciona fagulhas (recompensa de mini-games) */
  addSparks: (amount: number) => void;
  /** mescla logs de hábitos vindos do servidor de sync (por habitId+date) */
  mergeRemoteLogs: (records: RemoteHabitLogRecord[]) => number;
}

export interface RemoteHabitLogRecord {
  habitId?: string;
  date?: string;
  deletedAt?: string | null;
}

export const useHabitsStore = create<HabitsStore>((set, get) => {
  const initial = load();
  return {
    ...initial,

    progress: () => habitProgress(SEED_HABITS, get().logs, today()),
    doneToday: () => doneCountToday(get().logs, today()),

    complete: (habitId) => {
      const r = completeHabit(get().logs, habitId, today());
      if (!r.completed) return 0;
      const next = { logs: r.logs, sparks: get().sparks + r.reward };
      persist(next);
      set(next);
      return r.reward;
    },

    addSparks: (amount) => {
      const next = { logs: get().logs, sparks: get().sparks + amount };
      persist(next);
      set(next);
    },

    mergeRemoteLogs: (records) => {
      let logs = get().logs;
      let changed = 0;
      for (const r of records) {
        if (!r || typeof r.habitId !== "string" || !r.habitId) continue;
        if (typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
        const exists = logs.some((l) => l.habitId === r.habitId && l.date === r.date);
        if (r.deletedAt) {
          if (exists) {
            logs = logs.filter((l) => !(l.habitId === r.habitId && l.date === r.date));
            changed++;
          }
        } else if (!exists) {
          logs = [...logs, { habitId: r.habitId, date: r.date }];
          changed++;
        }
      }
      if (changed > 0) {
        const next = { logs, sparks: get().sparks };
        persist(next);
        set(next);
      }
      return changed;
    },
  };
});

export { SEED_HABITS };
