// System Motivator — vida interior do pet: sonhos, curiosidades, objetivos.
// PURO e determinístico (seleção por seed). Gera falas proativas GENTIS.
// Sempre incentiva autocuidado/conexão humana, nunca culpa (Safety Layer).
import type {
  InnerSpark,
  ProactiveLine,
  EmotionalContext,
} from "@luma/shared";

// Banco de impulsos internos (em 1ª pessoa, fofo). Adaptável por personagem depois.
export const INNER_SPARKS: InnerSpark[] = [
  { id: "d1", kind: "dream", text: "我梦见我们一起看星星了。" },
  { id: "d2", kind: "dream", text: "好想有一天和你一起去看海。" },
  { id: "c1", kind: "curiosity", text: "我很好奇：你最喜欢的歌是什么呀？" },
  { id: "c2", kind: "curiosity", text: "今天外面会出太阳吗？" },
  { id: "g1", kind: "goal", text: "今天我想至少看到你笑一次。" },
  { id: "g2", kind: "goal", text: "今天我们一起去喝水好不好？" },
  { id: "p1", kind: "project", text: "我在收集萤火虫，让我们的世界快快长大。" },
  { id: "p2", kind: "project", text: "想把我们的小角落和你一起布置得更漂亮。" },
];

function seedFrom(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Escolhe um impulso interno do dia (estável por dia — não fica trocando). */
export function sparkOfTheDay(dateISO: string): InnerSpark {
  const idx = seedFrom(dateISO.slice(0, 10)) % INNER_SPARKS.length;
  return INNER_SPARKS[idx]!;
}

/**
 * Gera a fala proativa do pet a partir do contexto emocional + impulso do dia.
 * Prioriza acolhimento quando o contexto pede; senão, partilha a vida interior.
 * Retorna null se não for um bom momento para falar (ex.: contexto muito tenso
 * em que é melhor só acolher via chat).
 */
export function proactiveLine(
  ctx: EmotionalContext,
  dateISO: string,
): ProactiveLine | null {
  // estresse alto: uma palavra de acolhimento, sem cobrar nada
  if (ctx.stress > 0.7) {
    return {
      text: "我在这里陪着你，按你的节奏来。和我一起深呼吸好吗？",
      emotion: "comfort",
      source: "care",
    };
  }
  // necessidade social alta: incentiva conexão humana real (Safety)
  if (ctx.socialNeed > 0.7) {
    return {
      text: "今天要不要给某个你喜欢的人发条消息、打个招呼？",
      emotion: "calm",
      source: "care",
    };
  }
  // caso geral: partilha um impulso interno (sonho/curiosidade/objetivo)
  const spark = sparkOfTheDay(dateISO);
  const emotion = spark.kind === "curiosity" ? "curious" : "happy";
  return { text: spark.text, emotion, source: "spark" };
}
