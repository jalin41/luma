// 轻量需求系统（饱食度 / 清洁度）的纯函数：
// 随真实时间缓慢下降（最多按 24 小时算），喂食/清洁回升；低值时给出一句温和的文字提示（不显示数值条）。
export interface NeedsSnapshot {
  hunger: number;
  clean: number;
  lastTickAt: string;
}

export const NEEDS_DEFAULTS: NeedsSnapshot = {
  hunger: 72,
  clean: 78,
  lastTickAt: new Date().toISOString(),
};

/** 每小时下降速度：约 9 小时会饿、约 17 小时会想洗澡，夜间挂机不会掉太狠 */
export const HUNGER_DECAY_PER_HOUR = 4;
export const CLEAN_DECAY_PER_HOUR = 2.5;
export const FEED_GAIN = 28;
export const CLEAN_GAIN = 30;
export const NEED_HINT_THRESHOLD = 35;

export function clampNeed(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

/** 按经过的时间衰减饱食度/清洁度（最多累计 24 小时） */
export function decayNeeds(needs: NeedsSnapshot, nowISO: string): NeedsSnapshot {
  const now = Date.parse(nowISO);
  const last = Date.parse(needs.lastTickAt);
  if (!Number.isFinite(now)) return { ...needs };
  if (!Number.isFinite(last)) return { ...needs, lastTickAt: nowISO };
  const elapsed = now - last;
  if (elapsed <= 0) return { ...needs };
  const hours = Math.min(elapsed / 3_600_000, 24);
  return {
    hunger: clampNeed(needs.hunger - HUNGER_DECAY_PER_HOUR * hours),
    clean: clampNeed(needs.clean - CLEAN_DECAY_PER_HOUR * hours),
    lastTickAt: nowISO,
  };
}

/** 喂食：先结算衰减，再恢复饱食度 */
export function feedNeeds(needs: NeedsSnapshot, nowISO: string): NeedsSnapshot {
  const cur = decayNeeds(needs, nowISO);
  return { ...cur, hunger: clampNeed(cur.hunger + FEED_GAIN) };
}

/** 清洁：先结算衰减，再恢复清洁度 */
export function cleanNeeds(needs: NeedsSnapshot, nowISO: string): NeedsSnapshot {
  const cur = decayNeeds(needs, nowISO);
  return { ...cur, clean: clampNeed(cur.clean + CLEAN_GAIN) };
}

export interface NeedHint {
  kind: "hungry" | "dirty";
  text: string;
}

/** 需求较低时返回一句主动的、温和的请求；都还好时返回 null */
export function needHintFor(hunger: number, clean: number): NeedHint | null {
  if (hunger < NEED_HINT_THRESHOLD) {
    return { kind: "hungry", text: "肚子有点饿了，咕咕叫啦… 可以喂我吃点东西吗？🍖" };
  }
  if (clean < NEED_HINT_THRESHOLD) {
    return { kind: "dirty", text: "身上有点脏兮兮的… 可以帮我洗个澡吗？🫧" };
  }
  return null;
}
