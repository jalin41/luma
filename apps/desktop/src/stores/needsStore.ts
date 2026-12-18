// 需求 store — 饱食度/清洁度的持久化与衰减（kv key: luma.needs.v1）。
import { create } from "zustand";
import { kvGet, kvSet } from "../repositories";
import {
  NEEDS_DEFAULTS,
  clampNeed,
  cleanNeeds,
  decayNeeds,
  feedNeeds,
  type NeedsSnapshot,
} from "../lib/needs";

const LS_KEY = "luma.needs.v1";

function load(): NeedsSnapshot {
  try {
    const raw = kvGet(LS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<NeedsSnapshot>;
      const base: NeedsSnapshot = {
        hunger: typeof p.hunger === "number" ? clampNeed(p.hunger) : NEEDS_DEFAULTS.hunger,
        clean: typeof p.clean === "number" ? clampNeed(p.clean) : NEEDS_DEFAULTS.clean,
        lastTickAt: typeof p.lastTickAt === "string" ? p.lastTickAt : new Date().toISOString(),
      };
      return decayNeeds(base, new Date().toISOString());
    }
  } catch {
    /* ignore */
  }
  return { ...NEEDS_DEFAULTS, lastTickAt: new Date().toISOString() };
}

function persist(s: NeedsSnapshot) {
  try {
    kvSet(LS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

interface NeedsStore extends NeedsSnapshot {
  /** 按当前时间结算衰减（调用时机：启动时、每 30 秒） */
  tick: () => void;
  /** 喂食 */
  feed: () => void;
  /** 清洁（方法名避开 clean 数值字段） */
  wash: () => void;
}

export const useNeedsStore = create<NeedsStore>((set, get) => {
  const initial = load();
  const current = (): NeedsSnapshot => ({
    hunger: get().hunger,
    clean: get().clean,
    lastTickAt: get().lastTickAt,
  });
  const apply = (next: NeedsSnapshot) => {
    persist(next);
    set({ hunger: next.hunger, clean: next.clean, lastTickAt: next.lastTickAt });
  };
  return {
    ...initial,
    tick: () => apply(decayNeeds(current(), new Date().toISOString())),
    feed: () => apply(feedNeeds(current(), new Date().toISOString())),
    wash: () => apply(cleanNeeds(current(), new Date().toISOString())),
  };
});
