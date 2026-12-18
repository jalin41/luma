// 窗口控制封装（完整面板模式 ↔ 桌宠模式、动态高度、置顶、隐藏/关闭、事件监听）。
// 使用 window.__TAURI__ 全局 API（withGlobalTauri），避免静态导入被 Vite 外部化后在 webview 里解析失败。
export type AppWindowMode = "panel" | "pet";

type TauriPos = { x: number; y: number };

type TauriWindowApi = {
  setSize(size: unknown): Promise<void>;
  setPosition(pos: unknown): Promise<void>;
  setAlwaysOnTop(value: boolean): Promise<void>;
  center(): Promise<void>;
  startDragging(): Promise<void>;
  outerPosition(): Promise<TauriPos>;
  scaleFactor(): Promise<number>;
  hide(): Promise<void>;
  close(): Promise<void>;
  setIgnoreCursorEvents(value: boolean): Promise<void>;
};

interface TauriGlobal {
  __TAURI__?: {
    core?: {
      invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
    window?: {
      getCurrentWindow?: () => TauriWindowApi;
      cursorPosition?: () => Promise<TauriPos>;
    };
    dpi?: {
      LogicalSize?: new (width: number, height: number) => unknown;
      LogicalPosition?: new (x: number, y: number) => unknown;
    };
    event?: {
      listen?: (event: string, handler: () => void) => Promise<() => void>;
    };
  };
}

const PANEL_SIZE = { width: 420, height: 640 };
/** 桌宠模式基础尺寸（高度会随气泡/输入框动态增加，底边保持不动） */
export const PET_WINDOW_SIZE = { width: 220, height: 270 };

let lastPetHeight = PET_WINDOW_SIZE.height;
/** 程序自身调整窗口位置（自动伸缩/居中）的时间窗，用于避免误判为用户拖动 */
let autoMoveUntil = 0;
/** 上次成功应用的模式：避免 Home→DesktopPet 切换时重复 resize/center */
let lastAppliedMode: AppWindowMode | null = null;
/** 进入完整面板前保存的桌宠位置，回来时恢复，避免重置用户拖好的位置 */
let savedPetPos: TauriPos | null = null;
/** scaleFactor 缓存（偶尔刷新，减少 90ms 轮询的 IPC 次数） */
let scaleCache = { value: 1, at: 0 };
/** 窗口操作串行队列：避免 applyWindowMode 与动态高度调整并发导致尺寸被覆盖 */
let windowQueue: Promise<void> = Promise.resolve();
function enqueueWindowOp(task: () => Promise<void>): Promise<void> {
  const next = windowQueue.then(task, task);
  windowQueue = next.catch(() => undefined);
  return next;
}

export function markPetAutoMove(ms = 500): void {
  autoMoveUntil = Date.now() + ms;
}

export function isPetAutoMoving(): boolean {
  return Date.now() < autoMoveUntil;
}

function tauri(): TauriGlobal["__TAURI__"] | undefined {
  return (window as unknown as TauriGlobal).__TAURI__;
}

export function isTauriEnv(): boolean {
  return Boolean(tauri()?.window?.getCurrentWindow);
}

/** 完整面板模式启用系统 Acrylic 模糊；桌宠模式关闭（保持透明穿透） */
export async function setWindowGlass(enabled: boolean): Promise<void> {
  try {
    await tauri()?.core?.invoke?.("set_window_glass", { enabled });
  } catch (e) {
    console.warn("切换窗口玻璃效果失败", e);
  }
}

/** 切换窗口尺寸、置顶与居中，使其适配完整面板或桌宠模式 */
export function applyWindowMode(mode: AppWindowMode): Promise<void> {
  return enqueueWindowOp(() => applyWindowModeNow(mode));
}

async function applyWindowModeNow(mode: AppWindowMode): Promise<void> {
  const t = tauri();
  const win = t?.window?.getCurrentWindow?.();
  if (!win) return;
  if (lastAppliedMode === mode) return;
  const LogicalSize = t?.dpi?.LogicalSize;
  const LogicalPosition = t?.dpi?.LogicalPosition;
  const previousMode = lastAppliedMode;
  try {
    if (mode === "pet") {
      await setWindowGlass(false);
      await win.setIgnoreCursorEvents(false).catch(() => undefined);
      await win.setAlwaysOnTop(true);
      if (LogicalSize) {
        await win.setSize(new LogicalSize(PET_WINDOW_SIZE.width, PET_WINDOW_SIZE.height));
        lastPetHeight = PET_WINDOW_SIZE.height;
      }
      markPetAutoMove(900);
      if (savedPetPos && LogicalPosition) {
        await win.setPosition(new LogicalPosition(savedPetPos.x, savedPetPos.y));
      } else {
        await win.center();
      }
      scaleCache = { value: 1, at: 0 };
      lastAppliedMode = "pet";
    } else {
      await setWindowGlass(true);
      // 离开桌宠模式前记住它当前的位置（用户可能拖到了屏幕某处）
      if (previousMode === "pet") {
        const [factor, pos] = await Promise.all([
          win.scaleFactor().catch(() => 1),
          win.outerPosition().catch(() => null),
        ]);
        if (pos && factor > 0) {
          savedPetPos = { x: pos.x / factor, y: pos.y / factor };
        }
      }
      await win.setAlwaysOnTop(false);
      if (LogicalSize) {
        await win.setSize(new LogicalSize(PANEL_SIZE.width, PANEL_SIZE.height));
      }
      await win.center();
      scaleCache = { value: 1, at: 0 };
      lastAppliedMode = "panel";
    }
  } catch (e) {
    console.warn("切换窗口模式失败", e);
  }
}

/**
 * 调整桌宠窗口高度，保持窗口底边位置不变（向上/向下伸缩）。
 * 用于气泡或输入框出现/收起时自适应，避免固定大窗口占桌面。
 */
export function resizePetWindowHeight(height: number): Promise<void> {
  return enqueueWindowOp(() => resizePetWindowHeightNow(height));
}

async function resizePetWindowHeightNow(height: number): Promise<void> {
  const t = tauri();
  const win = t?.window?.getCurrentWindow?.();
  if (!win) return;
  const LS = t?.dpi?.LogicalSize;
  const LP = t?.dpi?.LogicalPosition;
  if (!LS) return;
  const next = Math.max(100, Math.round(height));
  if (next === lastPetHeight) return;
  const delta = next - lastPetHeight;
  lastPetHeight = next;
  markPetAutoMove(500);
  try {
    if (LP) {
      const factor = await win.scaleFactor().catch(() => 1);
      const pos = await win.outerPosition().catch(() => null);
      if (pos && factor > 0) {
        const newY = Math.max(0, pos.y / factor - delta);
        await win.setPosition(new LP(pos.x / factor, newY));
      }
    }
    await win.setSize(new LS(PET_WINDOW_SIZE.width, next));
  } catch (e) {
    console.warn("调整桌宠窗口高度失败", e);
  }
}

/** 按住宠物拖动整个窗口 */
export async function startWindowDrag(): Promise<void> {
  try {
    const win = tauri()?.window?.getCurrentWindow?.();
    if (win) await win.startDragging();
  } catch (e) {
    console.warn("拖动窗口失败", e);
  }
}

/** 置顶开关 */
export async function setWindowAlwaysOnTop(value: boolean): Promise<void> {
  try {
    await tauri()?.window?.getCurrentWindow?.().setAlwaysOnTop(value);
  } catch (e) {
    console.warn("切换置顶失败", e);
  }
}

/** 设置窗口是否忽略鼠标事件（true = 整窗鼠标穿透） */
export async function setIgnoreCursorEvents(ignore: boolean): Promise<void> {
  try {
    await tauri()?.window?.getCurrentWindow?.().setIgnoreCursorEvents(ignore);
  } catch (e) {
    console.warn("设置鼠标穿透失败", e);
  }
}

export interface PointerContext {
  /** 光标相对窗口左上角的逻辑坐标 */
  localX: number;
  localY: number;
  /** 窗口左上角物理坐标 */
  winX: number;
  winY: number;
}

/** 读取全局光标位置 + 窗口位置 + 缩放系数，用于透明区域鼠标穿透判断 */
export async function getPointerContext(): Promise<PointerContext | null> {
  const t = tauri();
  const win = t?.window?.getCurrentWindow?.();
  const cursorFn = t?.window?.cursorPosition;
  if (!win || !cursorFn) return null;
  try {
    const now = Date.now();
    const needScale = now - scaleCache.at > 5_000;
    const [cursor, outer, factor] = await Promise.all([
      cursorFn(),
      win.outerPosition(),
      needScale
        ? win.scaleFactor().catch(() => scaleCache.value || 1)
        : Promise.resolve(scaleCache.value || 1),
    ]);
    const f = factor > 0 ? factor : 1;
    if (needScale) scaleCache = { value: f, at: now };
    return {
      localX: (cursor.x - outer.x) / f,
      localY: (cursor.y - outer.y) / f,
      winX: outer.x,
      winY: outer.y,
    };
  } catch {
    return null;
  }
}

/** 隐藏到托盘 */
export async function hideAppWindow(): Promise<void> {
  try {
    await tauri()?.window?.getCurrentWindow?.().hide();
  } catch (e) {
    console.warn("隐藏窗口失败", e);
  }
}

/** 关闭窗口（退出应用） */
export async function closeAppWindow(): Promise<void> {
  try {
    await tauri()?.window?.getCurrentWindow?.().close();
  } catch (e) {
    console.warn("关闭窗口失败", e);
  }
}

/** 监听来自 Rust 托盘/菜单的事件，返回取消监听函数 */
export function listenTauriEvent(event: string, handler: () => void): () => void {
  const listen = tauri()?.event?.listen;
  if (!listen) return () => {};
  let unlisten: (() => void) | null = null;
  let cancelled = false;
  void listen(event, handler)
    .then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    })
    .catch(() => {
      /* ignore */
    });
  return () => {
    cancelled = true;
    unlisten?.();
  };
}
