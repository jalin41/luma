// 桌面宠物模式：透明置顶小窗口，只显示宠物本体 + 气泡 + 悬停才出现的快捷按钮。
// 特性：
// - 按住宠物拖动；拖拽时摇摆；气泡/输入框出现时窗口动态伸缩（底边固定）
// - 透明区域鼠标穿透（光标不在宠物/气泡/按钮上时整窗忽略鼠标事件）
// - 悬停才显示按钮，避免误触；待机随机小动作（张望、小跳、打盹、跳舞、转圈、卖萌、害羞、晕乎乎）
// - 表情更丰富：贴贴=爱心眼、玩耍=><眼、卖萌=眨眼/害羞、休息=睡觉、等待回复=好奇、回复完成=开心
// - 右键菜单：提问 / 置顶开关 / 开机自启 / 回到完整面板 / 隐藏到托盘 / 退出
// - 气泡支持流式输出、展开全文、隐藏滚动条；Esc 收起输入框
import { useEffect, useRef, useState } from "react";
import type { PetExpression } from "@luma/characters";
import { stageScale } from "@luma/core";
import { findCharacter, usePetStore } from "../stores/petStore";
import { useAppStore } from "../stores/appStore";
import { useProgressStore } from "../stores/progressStore";
import { useShopStore } from "../stores/shopStore";
import { useChatStore } from "../stores/chatStore";
import { useWindowStore } from "../stores/windowStore";
import {
  applyWindowMode,
  closeAppWindow,
  getPointerContext,
  hideAppWindow,
  isPetAutoMoving,
  PET_WINDOW_SIZE,
  resizePetWindowHeight,
  setIgnoreCursorEvents,
  setWindowAlwaysOnTop,
  startWindowDrag,
} from "../lib/windowControl";
import { isAutostartEnabled, setAutostartEnabled } from "../lib/autostart";
import { needHintFor } from "../lib/needs";
import { useNeedsStore } from "../stores/needsStore";
import { PetView } from "./PetView";
import { Ghost3D } from "./Ghost3D";

type IdleAnim = "lookL" | "lookR" | "hop" | "nap" | "dance" | "spin" | "wink" | "shy" | "dizzy";

const IDLE_ACTIONS: Record<IdleAnim, { expr: PetExpression; ms: number }> = {
  lookL: { expr: "curious", ms: 2400 },
  lookR: { expr: "curious", ms: 2400 },
  hop: { expr: "happy", ms: 1500 },
  nap: { expr: "sleep", ms: 5200 },
  dance: { expr: "play", ms: 2600 },
  spin: { expr: "excited", ms: 1200 },
  wink: { expr: "wink", ms: 1600 },
  shy: { expr: "shy", ms: 2200 },
  dizzy: { expr: "dizzy", ms: 1700 },
};
const IDLE_POOL = Object.keys(IDLE_ACTIONS) as IdleAnim[];
/** 这些待机动作由 PetView 内层 CSS 动画驱动，外层不再叠加浮动 */
const INNER_DRIVEN: IdleAnim[] = ["hop", "dance", "nap", "wink", "shy", "dizzy"];

interface ReactionState {
  text?: string;
  expr: PetExpression;
}

interface RequestState {
  kind: "hungry" | "dirty" | "play";
  text: string;
}

const BASE_HEIGHT = PET_WINDOW_SIZE.height;
const BUBBLE_EXTRA = 96;
const BUBBLE_EXPANDED_EXTRA = 190;
const INPUT_EXTRA = 40;

export function DesktopPet() {
  const { adoptedDefId, petName } = useAppStore();
  const { signals, hydrate, runTick, interact } = usePetStore();
  const growth = useProgressStore((s) => s.growth);
  const care = useProgressStore((s) => s.care);
  const award = useProgressStore((s) => s.award);
  const dailyCheckin = useProgressStore((s) => s.dailyCheckin);
  const skinColors = useShopStore((s) => s.skinColors());
  const messages = useChatStore((s) => s.messages);
  const sending = useChatStore((s) => s.sending);
  const lastError = useChatStore((s) => s.lastError);
  const streamingText = useChatStore((s) => s.streamingText);
  const send = useChatStore((s) => s.send);
  const setWindowMode = useWindowStore((s) => s.setMode);
  const tickNeeds = useNeedsStore((s) => s.tick);

  const [showInput, setShowInput] = useState(false);
  const [draft, setDraft] = useState("");
  const [reaction, setReaction] = useState<ReactionState | null>(null);
  const [bubbleHidden, setBubbleHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [pinned, setPinned] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [idleAnim, setIdleAnim] = useState<IdleAnim | null>(null);
  const [autostart, setAutostart] = useState(false);
  const [request, setRequest] = useState<RequestState | null>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // 需求提示节流：最近一次用户活动时间 & 最近一次需求提示时间
  const lastActivityRef = useRef<number>(Date.now());
  const lastHintAtRef = useRef<number>(0);
  const hintTimerRef = useRef<number | null>(null);

  // 供鼠标穿透轮询使用的 DOM refs（命中测试）
  const petRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const expandRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const character = findCharacter(adoptedDefId);
  const displayName = petName.trim() || character.name;
  const scale = stageScale(growth.stage);
  const useGhost3D = character.category === "ghost";

  // ---- 派生状态 ----
  const lastPet = [...messages].reverse().find((m) => m.role === "pet");
  const idleExpr: PetExpression | null = idleAnim ? IDLE_ACTIONS[idleAnim].expr : null;
  const expression: PetExpression | undefined =
    reaction?.expr ?? (sending ? "curious" : (idleExpr ?? undefined));
  const bubbleText = sending
    ? (streamingText && streamingText.length > 0 ? streamingText : "……")
    : reaction?.text
      ? reaction.text
      : lastError
        ? `⚠️ ${lastError}`
        : request
          ? request.text
          : bubbleHidden
            ? null
            : (lastPet?.content ?? null);
  const canExpand = Boolean(
    bubbleText && !sending && !reaction?.text && !lastError && !request && bubbleText.length > 60,
  );
  const showRequestActions = Boolean(request && !sending && !reaction?.text && !lastError);
  const desiredHeight =
    BASE_HEIGHT +
    (bubbleText ? (expanded ? BUBBLE_EXPANDED_EXTRA : BUBBLE_EXTRA) : 0) +
    (showInput ? INPUT_EXTRA : 0);

  // 外层动画：拖动摇摆 / 待机张望、转圈 / 内层驱动的动作关闭外层 / 其余保持轻微浮动
  let petAnimation = "luma-pet-bob 3.4s ease-in-out infinite";
  if (dragging) {
    petAnimation = "luma-pet-swing 0.45s ease-in-out infinite alternate";
  } else if (reaction?.expr === "sleep" || (!reaction && !sending && idleAnim && INNER_DRIVEN.includes(idleAnim))) {
    petAnimation = "none";
  } else if (!reaction && !sending && idleAnim === "lookL") {
    petAnimation = "luma-pet-look-l 2.4s ease-in-out";
  } else if (!reaction && !sending && idleAnim === "lookR") {
    petAnimation = "luma-pet-look-r 2.4s ease-in-out";
  } else if (!reaction && !sending && idleAnim === "spin") {
    petAnimation = "luma-pet-spin 1s ease-in-out";
  }

  // ---- effects ----
  useEffect(() => {
    void applyWindowMode("pet");
    void hydrate();
    void isAutostartEnabled().then(setAutostart);
    dailyCheckin(); // 直接以桌宠模式启动时也要记录每日陪伴（幂等）
    tickNeeds();
    const id = setInterval(() => {
      runTick();
      tickNeeds();
    }, 30_000);
    return () => clearInterval(id);
  }, [hydrate, runTick, tickNeeds, dailyCheckin]);

  // 记录用户最近活动时间（聊天/互动/输入时刷新，悬停时也刷新）
  useEffect(() => {
    lastActivityRef.current = Date.now();
  }, [messages.length, reaction, showInput, dragging]);
  useEffect(() => {
    if (hovering) lastActivityRef.current = Date.now();
  }, [hovering]);

  // 需求提示：只在长时间空闲（≥90 秒无活动）、未悬停未输入时，最多每 3 分钟出现一次，6 秒后自动消失
  useEffect(() => {
    const check = () => {
      if (sending || reaction || showInput || menu || dragging || hovering) return;
      const now = Date.now();
      if (now - lastActivityRef.current < 90_000) return;
      if (now - lastHintAtRef.current < 180_000) return;
      const { hunger, clean } = useNeedsStore.getState();
      const hint = needHintFor(hunger, clean);
      // 饿了/脏了 → 主动请求照顾；否则偶尔主动请求陪玩
      const req: RequestState | null = hint
        ? { kind: hint.kind, text: hint.text }
        : Math.random() < 0.45
          ? { kind: "play", text: "陪我玩一会儿好不好？🎾" }
          : null;
      lastHintAtRef.current = now;
      if (!req) return;
      setRequest(req);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = window.setTimeout(() => setRequest(null), 10000);
    };
    const id = window.setInterval(check, 15_000);
    return () => {
      window.clearInterval(id);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, [sending, reaction, showInput, menu, dragging, hovering]);

  useEffect(() => {
    if (!reaction) return;
    const t = setTimeout(() => setReaction(null), 3200);
    return () => clearTimeout(t);
  }, [reaction]);

  useEffect(() => {
    setBubbleHidden(false);
    setExpanded(false);
  }, [messages.length, lastError]);

  // 气泡/输入框变化时动态调整窗口高度（底边保持不动）
  useEffect(() => {
    void resizePetWindowHeight(desiredHeight);
  }, [desiredHeight]);

  // 鼠标穿透 + 悬停 + 拖动检测轮询（串行调度，避免 IPC 慢时并发/竞争）
  useEffect(() => {
    let stopped = false;
    let ignoring = false;
    let prevX: number | null = null;
    let prevY: number | null = null;
    let dragTimer: number | null = null;
    let timer: number | null = null;

    const inside = (el: HTMLElement | null, x: number, y: number, pad: number): boolean => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    };

    const tick = async () => {
      if (stopped) return;
      const ctx = await getPointerContext();
      if (!ctx || stopped) return;

      // 窗口位置变化 → 正在被用户拖动（排除程序自身的居中/伸缩）
      if (ctx.winX !== prevX || ctx.winY !== prevY) {
        if (prevX !== null && !isPetAutoMoving()) {
          setDragging(true);
          if (dragTimer) window.clearTimeout(dragTimer);
          dragTimer = window.setTimeout(() => setDragging(false), 450);
        }
        prevX = ctx.winX;
        prevY = ctx.winY;
      }

      const petOver = inside(petRef.current, ctx.localX, ctx.localY, 8);
      const over =
        petOver ||
        inside(bubbleRef.current, ctx.localX, ctx.localY, 2) ||
        inside(controlsRef.current, ctx.localX, ctx.localY, 2) ||
        inside(expandRef.current, ctx.localX, ctx.localY, 4) ||
        inside(menuRef.current, ctx.localX, ctx.localY, 2);
      setHovering((v) => (v === over ? v : over));

      // 鼠标在宠物上时按相对位置做 3D 透视倾斜（离开后回正）
      const rect = petRef.current?.getBoundingClientRect();
      if (petOver && rect && rect.width > 0 && rect.height > 0) {
        const dx = Math.max(-1, Math.min(1, (ctx.localX - (rect.left + rect.width / 2)) / (rect.width / 2)));
        const dy = Math.max(-1, Math.min(1, (ctx.localY - (rect.top + rect.height / 2)) / (rect.height / 2)));
        const next = {
          x: Math.round(-dy * 14 * 10) / 10,
          y: Math.round(dx * 18 * 10) / 10,
        };
        setTilt((p) => (p.x === next.x && p.y === next.y ? p : next));
      } else {
        setTilt((p) => (p.x === 0 && p.y === 0 ? p : { x: 0, y: 0 }));
      }
      if (!over !== ignoring) {
        ignoring = !over;
        await setIgnoreCursorEvents(ignoring);
      }
    };

    const schedule = () => {
      if (stopped) return;
      timer = window.setTimeout(() => {
        void tick()
          .catch(() => undefined)
          .finally(schedule);
      }, 90);
    };
    schedule();
    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      if (dragTimer) window.clearTimeout(dragTimer);
      void setIgnoreCursorEvents(false);
    };
  }, []);

  // 待机随机小动作（只在空闲、未悬停、未输入时触发）
  useEffect(() => {
    if (sending || reaction || dragging || showInput || menu || hovering) {
      setIdleAnim(null);
      return;
    }
    let endTimer: number | null = null;
    const id = window.setInterval(() => {
      const act = IDLE_POOL[Math.floor(Math.random() * IDLE_POOL.length)]!;
      setIdleAnim(act);
      if (endTimer) window.clearTimeout(endTimer);
      endTimer = window.setTimeout(() => setIdleAnim(null), IDLE_ACTIONS[act].ms);
    }, 8500);
    return () => {
      window.clearInterval(id);
      if (endTimer) window.clearTimeout(endTimer);
    };
  }, [sending, reaction, dragging, showInput, menu, hovering]);

  // ---- 动作 ----
  const doInteract = (kind: "comfort" | "play" | "rest") => {
    interact(kind);
    care("interaction");
  };

  const reactFeed = () => {
    doInteract("comfort");
    useNeedsStore.getState().feed();
    setRequest(null);
    setReaction({ text: `${displayName} 啊呜啊呜，吃得津津有味～ 🍖`, expr: "eat" });
  };

  const reactDrink = () => {
    doInteract("comfort");
    setRequest(null);
    setReaction({ text: `${displayName} 咕咚咕咚喝了好多水，好清爽～ 💧`, expr: "drink" });
  };

  const reactClean = () => {
    doInteract("comfort");
    useNeedsStore.getState().wash();
    setRequest(null);
    setReaction({ text: `${displayName} 洗得香喷喷的，清爽多啦～ 🧼`, expr: "bathe" });
  };

  const reactComfort = () => {
    doInteract("comfort");
    setRequest(null);
    setReaction({ text: `${displayName} 好喜欢你，蹭蹭你～ 💗`, expr: "love" });
  };

  const reactPlay = () => {
    doInteract("play");
    setRequest(null);
    setReaction({ text: `${displayName} 玩得好开心！🎾`, expr: "play" });
  };

  const reactMoe = () => {
    doInteract("comfort");
    setRequest(null);
    const expr: PetExpression = Math.random() < 0.5 ? "wink" : "shy";
    setReaction({
      text: expr === "wink" ? `${displayName} 对你眨了眨眼～ 😉` : `${displayName} 害羞地红了脸 ☺️`,
      expr,
    });
  };

  const reactRest = () => {
    doInteract("rest");
    setRequest(null);
    setReaction({ text: `${displayName} 打了个盹，精神满满 😴`, expr: "sleep" });
  };

  const confirmRequest = () => {
    if (!request) return;
    if (request.kind === "hungry") reactFeed();
    else if (request.kind === "dirty") reactClean();
    else reactPlay();
  };

  const dismissRequest = () => {
    setRequest(null);
    lastHintAtRef.current = Date.now();
  };

  const quickSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    setRequest(null);
    setReaction(null);
    await send(character, text);
    interact("talk");
    care("interaction");
    const failed = Boolean(useChatStore.getState().lastError);
    if (!failed) award("first_talk");
    setReaction({ expr: failed ? "comfort" : "happy" });
  };

  const backToPanel = () => {
    setMenu(null);
    setWindowMode("panel");
    void applyWindowMode("panel");
  };

  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    void setWindowAlwaysOnTop(next);
  };

  const toggleAutostart = async () => {
    const next = !autostart;
    const res = await setAutostartEnabled(next);
    if (res.ok) setAutostart(next);
    setMenu(null);
  };

  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.max(4, Math.min(e.clientX, PET_WINDOW_SIZE.width - 146));
    const y = Math.max(4, Math.min(e.clientY, desiredHeight - 190));
    setMenu({ x, y });
  };

  const revealControls = showInput || hovering || Boolean(menu) || dragging;

  return (
    <div
      className="group relative flex h-full w-full select-none flex-col items-center justify-end overflow-hidden bg-transparent p-1.5 outline-none"
      onContextMenu={openMenu}
      onClick={() => {
        if (menu) setMenu(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setShowInput(false);
          setMenu(null);
        }
      }}
    >
      <style>{`
        @keyframes luma-pet-bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        @keyframes luma-pet-swing {
          from { transform: rotate(-9deg) translateY(-10px); }
          to { transform: rotate(9deg) translateY(-10px); }
        }
        @keyframes luma-pet-look-l {
          0%, 100% { transform: translateX(0) rotate(0deg); }
          30%, 70% { transform: translateX(-6px) rotate(-4deg); }
        }
        @keyframes luma-pet-look-r {
          0%, 100% { transform: translateX(0) rotate(0deg); }
          30%, 70% { transform: translateX(6px) rotate(4deg); }
        }
        @keyframes luma-pet-spin {
          0% { transform: rotate(0deg) scale(1); }
          50% { transform: rotate(180deg) scale(1.06); }
          100% { transform: rotate(360deg) scale(1); }
        }
        .luma-no-scrollbar::-webkit-scrollbar { display: none; }
        .luma-no-scrollbar { scrollbar-width: none; }
      `}</style>

      {/* 悬停才出现的“回到完整面板”按钮 */}
      <button
        ref={expandRef}
        type="button"
        onClick={backToPanel}
        title="回到完整面板"
        aria-label="回到完整面板"
        className={`absolute right-1.5 top-1.5 z-30 grid h-6 w-6 place-items-center rounded-lg border border-white/10 bg-luma-bg/80 text-xs text-luma-muted backdrop-blur transition hover:text-luma-ink ${
          revealControls ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        ⤢
      </button>

      {/* 右键菜单 */}
      {menu && (
        <div
          ref={menuRef}
          className="absolute z-50 w-[142px] overflow-hidden rounded-xl border border-white/10 bg-luma-bg/95 py-1 text-[11px] text-luma-ink backdrop-blur"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {(
            [
              { label: "💬 提问", run: () => { setShowInput(true); setMenu(null); } },
              { label: pinned ? "📌 取消置顶" : "📌 保持置顶", run: togglePin },
              { label: `🚀 开机自启：${autostart ? "已开启" : "未开启"}`, run: () => void toggleAutostart() },
              { label: "⤢ 回到完整面板", run: backToPanel },
              { label: "🫥 隐藏到托盘", run: () => { setMenu(null); void hideAppWindow(); } },
              { label: "✖ 退出 LUMA", run: () => { void closeAppWindow(); } },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.run}
              className="block w-full px-3 py-1.5 text-left transition hover:bg-white/10"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* 气泡：正在输入（流式）/ 互动反馈 / 错误 / 主动请求 / 最新回复 */}
      {bubbleText && (
        <div
          ref={bubbleRef}
          className={`relative z-10 mb-0.5 flex w-full shrink-0 flex-col text-center text-[11.5px] leading-relaxed text-luma-ink fade-up ${
            showRequestActions
              ? "px-1 py-0.5 [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]"
              : "rounded-2xl border border-white/10 bg-luma-bg/90 px-2.5 py-1.5 backdrop-blur"
          }`}
        >
          <div className="flex w-full items-start gap-1">
            <p
              className={`luma-no-scrollbar min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words ${
                expanded ? "max-h-[168px]" : "max-h-14"
              }`}
            >
              {bubbleText}
              {sending && streamingText && (
                <span className="ml-0.5 inline-block animate-pulse text-luma-accent">▍</span>
              )}
            </p>
            <div className="flex shrink-0 flex-col items-center gap-1">
              {!sending && !reaction?.text && !showRequestActions && (
                <button
                  type="button"
                  onClick={() => {
                    if (request) {
                      dismissRequest();
                    } else {
                      setBubbleHidden(true);
                    }
                  }}
                  aria-label="关闭气泡"
                  className="text-luma-muted transition hover:text-luma-ink"
                >
                  ×
                </button>
              )}
              {canExpand && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="text-[9px] text-luma-accent transition hover:underline"
                >
                  {expanded ? "收起" : "展开"}
                </button>
              )}
            </div>
          </div>
          {showRequestActions && request && (
            <div className="mt-1 flex w-full items-center justify-center gap-4">
              <button
                type="button"
                onClick={confirmRequest}
                className="text-[11px] font-bold text-luma-accent transition hover:underline [text-shadow:0_1px_2px_rgba(0,0,0,0.7)]"
              >
                {request.kind === "hungry" ? "喂它 🍖" : request.kind === "dirty" ? "帮它洗澡 🧼" : "陪它玩 🎾"}
              </button>
              <button
                type="button"
                onClick={dismissRequest}
                className="text-[11px] text-luma-muted transition hover:text-luma-ink [text-shadow:0_1px_2px_rgba(0,0,0,0.7)]"
              >
                等会儿
              </button>
            </div>
          )}
        </div>
      )}

      {/* 宠物本体：无阴影、干净透明；按住可拖动窗口 */}
      <div ref={petRef} className="relative flex shrink-0 items-end justify-center px-2 pb-1 pt-1">
        <div
          onMouseDown={(e) => {
            if (e.button === 0) void startWindowDrag();
          }}
          title="按住我拖动"
          className="relative cursor-grab active:cursor-grabbing"
          style={{ animation: useGhost3D ? "none" : petAnimation }}
        >
          <div
            className={`pointer-events-none transition-transform ${
              dragging ? "duration-150" : "duration-100"
            }`}
            style={{
              transform: useGhost3D
                ? undefined
                : `perspective(700px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${
                    hovering && !dragging ? 1.04 : 1
                  })`,
              transformStyle: "preserve-3d",
            }}
          >
            {useGhost3D ? (
              <Ghost3D
                expression={expression}
                size={Math.round(126 * scale)}
                skinColors={skinColors}
                tilt={tilt}
                dragging={dragging}
                idleAnim={idleAnim}
                hovering={hovering}
                fallback={
                  <PetView
                    character={character}
                    signals={signals}
                    expression={expression}
                    groundShadow={false}
                    size={126}
                    scale={scale}
                    skinColors={skinColors}
                    stage={growth.stage}
                    branch={growth.branch}
                  />
                }
              />
            ) : (
              <PetView
                character={character}
                signals={signals}
                expression={expression}
                groundShadow={false}
                size={126}
                scale={scale}
                skinColors={skinColors}
                stage={growth.stage}
                branch={growth.branch}
              />
            )}
          </div>
        </div>
      </div>

      {/* 输入框 + 快捷按钮：默认隐藏且不接收点击，悬停/输入/拖动时才出现 */}
      <div
        ref={controlsRef}
        className={`mt-0.5 flex w-full flex-col items-center gap-1 transition ${
          revealControls ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {showInput && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void quickSend();
            }}
            className="flex w-full shrink-0 items-center gap-1"
          >
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`问问 ${displayName}……`}
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-luma-bg/90 px-3 py-1.5 text-[11px] text-luma-ink outline-none backdrop-blur placeholder:text-luma-muted/60 focus:border-luma-accent/60"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="shrink-0 rounded-full bg-gradient-to-r from-luma-accent to-luma-accent2 px-3 py-1.5 text-[11px] font-bold text-luma-bg0 transition hover:brightness-110 disabled:opacity-40"
            >
              发送
            </button>
          </form>
        )}

        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2">
            {(
              [
                { label: "喂食", emoji: "🍖", action: reactFeed, tint: "border-amber-300/60" },
                { label: "喝水", emoji: "💧", action: reactDrink, tint: "border-sky-300/60" },
                { label: "清洁", emoji: "🧼", action: reactClean, tint: "border-teal-300/60" },
                { label: "玩耍", emoji: "🎾", action: reactPlay, tint: "border-lime-300/60" },
              ] as const
            ).map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={b.action}
                title={b.label}
                className="group/btn flex flex-col items-center gap-1 transition active:scale-95"
              >
                <span
                  aria-hidden
                  className={`grid h-8 w-8 place-items-center rounded-full border-2 bg-luma-bg/85 text-[15px] leading-none backdrop-blur-md transition group-hover/btn:scale-110 group-hover/btn:bg-luma-bg ${b.tint}`}
                >
                  {b.emoji}
                </span>
                <span className="rounded-full bg-luma-bg/85 px-1.5 py-[1px] text-[9px] font-semibold leading-tight text-luma-ink backdrop-blur-sm transition group-hover/btn:bg-luma-bg group-hover/btn:text-white">
                  {b.label}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                { label: "贴贴", emoji: "🫂", action: reactComfort, tint: "border-pink-300/60" },
                { label: "卖萌", emoji: "😊", action: reactMoe, tint: "border-yellow-300/60" },
                { label: "休息", emoji: "😴", action: reactRest, tint: "border-indigo-300/60" },
                { label: "提问", emoji: "💬", action: () => setShowInput((v) => !v), tint: "border-fuchsia-300/60" },
              ] as const
            ).map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={b.action}
                title={b.label}
                className="group/btn flex flex-col items-center gap-1 transition active:scale-95"
              >
                <span
                  aria-hidden
                  className={`grid h-8 w-8 place-items-center rounded-full border-2 bg-luma-bg/85 text-[15px] leading-none backdrop-blur-md transition group-hover/btn:scale-110 group-hover/btn:bg-luma-bg ${b.tint}`}
                >
                  {b.emoji}
                </span>
                <span className="rounded-full bg-luma-bg/85 px-1.5 py-[1px] text-[9px] font-semibold leading-tight text-luma-ink backdrop-blur-sm transition group-hover/btn:bg-luma-bg group-hover/btn:text-white">
                  {b.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
