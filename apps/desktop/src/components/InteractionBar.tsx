// Barra de interações (ações com o pet). Curtas, gentis, opcionais.
import type { InteractionKind } from "@luma/core";

export type InteractionAction = InteractionKind | "feed" | "clean" | "drink";

const ACTIONS: { kind: InteractionAction; label: string; emoji: string }[] = [
  { kind: "talk", label: "聊天", emoji: "💬" },
  { kind: "feed", label: "喂食", emoji: "🍖" },
  { kind: "drink", label: "喝水", emoji: "💧" },
  { kind: "play", label: "玩耍", emoji: "🎾" },
  { kind: "clean", label: "清洁", emoji: "🧼" },
  { kind: "comfort", label: "贴贴", emoji: "🫂" },
  { kind: "rest", label: "休息", emoji: "😴" },
  { kind: "checkin", label: "签到", emoji: "✅" },
];

export function InteractionBar({
  onAction,
}: {
  onAction: (kind: InteractionAction) => void;
}) {
  return (
    <div className="grid shrink-0 grid-cols-4 gap-2">
      {ACTIONS.map((a) => (
        <button
          key={a.kind}
          type="button"
          onClick={() => onAction(a.kind)}
          className="glass-btn group flex w-full flex-col items-center gap-1 rounded-2xl px-2 py-2 text-luma-ink transition hover:-translate-y-0.5 active:translate-y-0"
        >
          <span aria-hidden className="text-xl leading-none transition group-hover:scale-110">
            {a.emoji}
          </span>
          <span className="text-[12px] font-semibold leading-none text-luma-ink/80">
            {a.label}
          </span>
        </button>
      ))}
    </div>
  );
}
