// Event Engine — datas comemorativas mudam saudação/clima/cena. PURO e
// determinístico (decidido pela data). Inspiração conceitual: Animal Crossing.
// Datas BR. Aniversários do usuário e do pet são opcionais (vindos do app).
import type { SeasonalEvent, EventId } from "@luma/shared";

interface FixedEvent {
  id: EventId;
  name: string;
  emoji: string;
  greeting: string;
  weatherHint?: string;
  /** mês (1-12) e dia; janela de +/- `window` dias */
  month: number;
  day: number;
  window: number;
}

// Eventos de data fixa (BR). Hemisfério sul para estações.
const FIXED: FixedEvent[] = [
  { id: "new_year", name: "元旦", emoji: "🎆", greeting: "新年快乐！愿新的一年我们一起闪闪发光。", weatherHint: "stars", month: 1, day: 1, window: 1 },
  { id: "valentine_br", name: "情人节", emoji: "💗", greeting: "今天要好好爱值得爱的人——也包括你自己。", month: 6, day: 12, window: 0 },
  { id: "halloween", name: "万圣节", emoji: "🎃", greeting: "嘘！开玩笑的……今天我只是可爱地变了个装。", weatherHint: "stars", month: 10, day: 31, window: 1 },
  { id: "christmas", name: "圣诞节", emoji: "🎄", greeting: "圣诞快乐！我最喜欢的礼物就是你的陪伴。", weatherHint: "stars", month: 12, day: 25, window: 2 },
];

// Estações (hemisfério sul, aproximado) — janelas amplas, baixa prioridade.
const SEASONS: FixedEvent[] = [
  { id: "winter", name: "冬天", emoji: "❄️", greeting: "天冷了……要不要来杯热茶，暖暖地靠在一起？", weatherHint: "soft_rain", month: 6, day: 21, window: 10 },
  { id: "spring", name: "春天", emoji: "🌸", greeting: "春天来啦！我闻到了新花的香味。", weatherHint: "sunny", month: 9, day: 23, window: 10 },
];

function within(now: Date, e: FixedEvent): boolean {
  const year = now.getFullYear();
  const target = new Date(year, e.month - 1, e.day);
  const diffDays = Math.abs((now.getTime() - target.getTime()) / 86_400_000);
  return diffDays <= e.window;
}

function toEvent(e: FixedEvent): SeasonalEvent {
  return {
    id: e.id,
    name: e.name,
    emoji: e.emoji,
    greeting: e.greeting,
    ...(e.weatherHint ? { weatherHint: e.weatherHint } : {}),
  };
}

export interface BirthdayInput {
  /** "MM-DD" do aniversário do usuário (opcional) */
  userBirthday?: string;
  /** "MM-DD" da adoção do pet (vira "aniversário" do pet) */
  petBirthday?: string;
}

function mmdd(d: Date): string {
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Retorna o evento ativo hoje (ou null). Prioridade: aniversários > datas fixas
 * > estações. Determinístico pela data fornecida.
 */
export function activeEvent(
  now: Date,
  birthdays: BirthdayInput = {},
): SeasonalEvent | null {
  const today = mmdd(now);

  if (birthdays.userBirthday === today) {
    return {
      id: "user_birthday",
      name: "你的生日",
      emoji: "🎂",
      greeting: "生日快乐！能有你在身边，是我的幸运。🎉",
      weatherHint: "sunny",
    };
  }
  if (birthdays.petBirthday === today) {
    return {
      id: "pet_birthday",
      name: "宠物的生日",
      emoji: "🥳",
      greeting: "今天是我们相遇的纪念日——谢谢你一直照顾我！",
      weatherHint: "stars",
    };
  }

  for (const e of FIXED) if (within(now, e)) return toEvent(e);
  for (const e of SEASONS) if (within(now, e)) return toEvent(e);
  return null;
}
