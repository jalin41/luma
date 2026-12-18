// 窗口模式 store — 记住用户上次用的是完整面板还是桌宠模式。
import { create } from "zustand";
import { kvGet, kvSet } from "../repositories";
import type { AppWindowMode } from "../lib/windowControl";

const LS_KEY = "luma.windowMode";

function loadMode(): AppWindowMode {
  try {
    return kvGet(LS_KEY) === "pet" ? "pet" : "panel";
  } catch {
    return "panel";
  }
}

interface WindowStore {
  mode: AppWindowMode;
  setMode: (mode: AppWindowMode) => void;
}

export const useWindowStore = create<WindowStore>((set) => ({
  mode: loadMode(),
  setMode: (mode) => {
    try {
      kvSet(LS_KEY, mode);
    } catch {
      /* ignore */
    }
    set({ mode });
  },
}));
