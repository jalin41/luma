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
    <div className="flex flex-wrap justify-center gap-2">
      {ACTIONS.map((a) => (
        <button
          key={a.kind}
          type="button"
          onClick={() => onAction(a.kind)}
          className="group flex flex-col items-center gap-0.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 text-luma-ink backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/[0.12] active:translate-y-0"
        >
          <span aria-hidden className="text-lg transition group-hover:scale-110">
            {a.emoji}
          </span>
          <span className="text-[11px] text-luma-muted">{a.label}</span>
        </button>
      ))}
    </div>
  );
}
