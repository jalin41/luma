// Chat — conversa com o pet. Usa o chatStore (Safety + Memory + Relationship).
import { useState, useRef, useEffect } from "react";
import type { CharacterDef } from "@luma/shared";
import { crisisResources } from "@luma/core";
import { useChatStore } from "../stores/chatStore";
import { useProgressStore } from "../stores/progressStore";
import { useSupportStore } from "../stores/supportStore";

interface ChatProps {
  character: CharacterDef;
  petName: string;
  onEmotion?: (emotion: string) => void;
}

export function Chat({ character, petName, onEmotion }: ChatProps) {
  const { messages, sending, send, greet, offeredResources, lastError, streamingText } = useChatStore();
  const award = useProgressStore((s) => s.award);
  const country = useSupportStore((s) => s.country);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    greet(character);
  }, [character, greet]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleSend = async () => {
    const value = text;
    if (!value.trim()) return;
    setText("");
    const emotion = await send(character, value);
    onEmotion?.(emotion);
    award("first_talk"); // badge de primeira conversa (idempotente)
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="glass-card min-h-0 flex-1 space-y-2.5 overflow-auto rounded-[24px] p-3">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex fade-up ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[82%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                m.role === "user"
                  ? "liquid-user-bubble rounded-br-md"
                  : "glass-card rounded-bl-md text-luma-ink"
              }`}
            >
              {m.role === "pet" && (
                <span className="mb-0.5 block text-[10px] font-semibold text-luma-accent">
                  {petName}
                </span>
              )}
              {m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            {streamingText ? (
              <div className="glass-card max-w-[82%] whitespace-pre-wrap rounded-2xl rounded-bl-md px-3.5 py-2 text-sm leading-relaxed text-luma-ink">
                <span className="mb-0.5 block text-[10px] font-semibold text-luma-accent">
                  {petName}
                </span>
                {streamingText}
              </div>
            ) : (
              <div className="glass-card flex items-center gap-1 rounded-2xl rounded-bl-md px-3.5 py-2.5">
                <Dot delay={0} />
                <Dot delay={150} />
                <Dot delay={300} />
              </div>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {lastError && (
        <div className="glass-warning shrink-0 rounded-2xl px-3 py-2 text-[11px] leading-relaxed text-orange-100 fade-up">
          {lastError}
        </div>
      )}

      {/* Safety Layer detectou sinal sensível → oferece recursos reais (não-clínico) */}
      {offeredResources && (
        <div className="glass-card space-y-1.5 rounded-2xl p-3 fade-up">
          <p className="text-[12px] font-medium text-luma-ink">
            你不是一个人。如果想现在找人聊聊：
          </p>
          {crisisResources(country).map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-luma-muted">{r.name}</span>
              {r.phone && (
                <a
                  href={`tel:${r.phone}`}
                  className="shrink-0 rounded-lg bg-emerald-400/20 px-2 py-0.5 text-xs font-bold text-emerald-200"
                >
                  📞 {r.phone}
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder={`和 ${petName} 聊天……`}
          className="glass-input flex-1 rounded-2xl px-4 py-2.5 text-sm text-luma-ink outline-none"
        />
        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={sending || !text.trim()}
          className="glass-btn-primary rounded-2xl px-4 py-2.5 text-sm font-bold disabled:opacity-40"
        >
          发送
        </button>
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: number }) {
  return (
    <span
      className="block h-2 w-2 rounded-full bg-luma-ink/60"
      style={{ animation: `luma-bounce 1s ${delay}ms infinite ease-in-out` }}
    >
      <style>{`@keyframes luma-bounce{0%,80%,100%{transform:translateY(0);opacity:.5}40%{transform:translateY(-4px);opacity:1}}`}</style>
    </span>
  );
}
