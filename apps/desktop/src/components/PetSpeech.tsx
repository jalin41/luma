// Balão de fala proativa do pet (Casa). Mostra saudação de evento sazonal, se
// houver, ou a vida interior do pet (System Motivator) conforme o contexto
// emocional. Gentil e opt-in — pode ser dispensado.
import { useEffect, useMemo, useState } from "react";
import {
  inferEmotion,
  proactiveLine,
  activeEvent,
} from "@luma/core";
import { useChatStore } from "../stores/chatStore";
import { useProgressStore } from "../stores/progressStore";
import { useHabitsStore } from "../stores/habitsStore";

export function PetSpeech() {
  const relationship = useChatStore((s) => s.relationship);
  const streak = useProgressStore((s) => s.streak.current);
  const habitsToday = useHabitsStore((s) => s.doneToday());
  const [dismissed, setDismissed] = useState(false);

  const line = useMemo(() => {
    const now = new Date();
    const event = activeEvent(now);
    if (event) {
      return { text: `${event.emoji} ${event.greeting}`, source: "event" as const };
    }
    const emotion = inferEmotion({ streak, habitsToday, friendship: relationship.friendship });
    const pl = proactiveLine(emotion, now.toISOString());
    return pl ? { text: pl.text, source: pl.source } : null;
    // recalcula quando muda algo relevante do dia
  }, [streak, habitsToday, relationship.friendship]);

  // reaparece quando a fala muda
  useEffect(() => {
    setDismissed(false);
  }, [line?.text]);

  if (!line || dismissed) return null;

  return (
    <div className="glass-bubble fade-up relative w-full max-w-[270px] rounded-2xl px-4 py-2 pr-7 text-center">
      <p className="text-[12.5px] font-medium leading-relaxed text-luma-ink">
        {line.text}
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="关闭"
        className="absolute right-2 top-1.5 text-sm leading-none text-luma-muted transition hover:text-luma-ink"
      >
        ×
      </button>
    </div>
  );
}
