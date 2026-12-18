// Achievement Engine — badges + streak com proteção gentil.
// Sem comparação social, sem expirar, sem punir (docs/12). PURO.
import type {
  BadgeDef,
  UnlockedBadge,
  StreakState,
} from "@luma/shared";

export const DEFAULT_STREAK: StreakState = {
  current: 0,
  best: 0,
  lastDate: null,
  freezes: 2, // começa com 2 "folgas" (streak freeze)
};

// Catálogo de badges. `secret` só aparece após desbloquear.
export const BADGES: BadgeDef[] = [
  { id: "first_meeting", title: "初次相遇", description: "你领养了你的伙伴。", emoji: "🥚", group: "bond" },
  { id: "first_week", title: "相伴一周", description: "一起度过了 7 天。", emoji: "🗓️", group: "bond" },
  { id: "first_talk", title: "第一次聊天", description: "你们第一次说上了话。", emoji: "💬", group: "bond" },
  { id: "bonded", title: "深深的羁绊", description: "你们的感情变得很牢固。", emoji: "✨", group: "bond" },
  { id: "habit_3", title: "坚持不懈", description: "连续 3 天照顾自己。", emoji: "🌱", group: "habit" },
  { id: "habit_7", title: "稳稳的一周", description: "连续 7 天照顾自己。", emoji: "🔥", group: "habit" },
  { id: "habit_30", title: "照顾自己一个月", description: "坚持了 30 天的习惯。", emoji: "🏵️", group: "habit" },
  { id: "first_evolution", title: "第一次成长", description: "你的宠物成长到了新阶段。", emoji: "🌟", group: "growth" },
  { id: "grown_up", title: "长大了", description: "你的宠物进入了成年期。", emoji: "🦋", group: "growth" },
  { id: "night_owl", title: "夜猫子", description: "深夜照顾了宠物。", emoji: "🌙", group: "discovery", secret: true },
];

const BADGE_INDEX = new Map(BADGES.map((b) => [b.id, b]));

export function getBadge(id: string): BadgeDef | undefined {
  return BADGE_INDEX.get(id);
}

/** Desbloqueia um badge se ainda não estiver desbloqueado. Idempotente. */
export function unlockBadge(
  unlocked: UnlockedBadge[],
  id: string,
  nowISO = new Date().toISOString(),
): { list: UnlockedBadge[]; isNew: boolean } {
  if (!BADGE_INDEX.has(id)) return { list: unlocked, isNew: false };
  if (unlocked.some((u) => u.id === id)) return { list: unlocked, isNew: false };
  return { list: [...unlocked, { id, unlockedAt: nowISO }], isNew: true };
}

// ---- Streak com proteção gentil ----

function daysBetween(a: string, b: string): number {
  const da = Date.parse(`${a}T00:00:00Z`);
  const db = Date.parse(`${b}T00:00:00Z`);
  return Math.round((db - da) / 86_400_000);
}

export interface StreakUpdate {
  streak: StreakState;
  /** quebrou e foi protegido por uma folga? */
  usedFreeze: boolean;
  /** a sequência cresceu hoje? */
  grew: boolean;
}

/**
 * Atualiza o streak com a data de hoje (YYYY-MM-DD).
 * - mesmo dia: sem mudança;
 * - dia seguinte: +1;
 * - pulou 1 dia mas tem folga: consome folga e mantém;
 * - pulou demais (sem folga): reinicia em 1, SEM drama (a UI deve acolher).
 */
export function registerStreakDay(
  streak: StreakState,
  today: string,
): StreakUpdate {
  if (streak.lastDate === null) {
    const s = { ...streak, current: 1, best: Math.max(1, streak.best), lastDate: today };
    return { streak: s, usedFreeze: false, grew: true };
  }
  const gap = daysBetween(streak.lastDate, today);

  if (gap <= 0) {
    return { streak, usedFreeze: false, grew: false };
  }
  if (gap === 1) {
    const current = streak.current + 1;
    return {
      streak: { ...streak, current, best: Math.max(current, streak.best), lastDate: today },
      usedFreeze: false,
      grew: true,
    };
  }
  // pulou (gap >= 2). Tenta usar UMA folga p/ cobrir o buraco de 1 dia.
  if (gap === 2 && streak.freezes > 0) {
    const current = streak.current + 1;
    return {
      streak: {
        ...streak,
        current,
        best: Math.max(current, streak.best),
        lastDate: today,
        freezes: streak.freezes - 1,
      },
      usedFreeze: true,
      grew: true,
    };
  }
  // sem folga suficiente: recomeça gentilmente
  return {
    streak: { ...streak, current: 1, lastDate: today },
    usedFreeze: false,
    grew: false,
  };
}

/** Badges de hábito desbloqueáveis a partir do streak atual. */
export function streakBadges(streak: StreakState): string[] {
  const ids: string[] = [];
  if (streak.best >= 3) ids.push("habit_3");
  if (streak.best >= 7) ids.push("habit_7");
  if (streak.best >= 30) ids.push("habit_30");
  return ids;
}
