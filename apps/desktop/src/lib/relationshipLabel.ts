// Rótulos qualitativos do relacionamento (NUNCA números — ver docs/01).
import type { Relationship } from "@luma/shared";
import { relationshipStage } from "@luma/core";

const LABEL: Record<string, { text: string; emoji: string }> = {
  stranger: { text: "互相认识中", emoji: "🌱" },
  acquaintance: { text: "破冰中", emoji: "🌤️" },
  friend: { text: "朋友", emoji: "💛" },
  close: { text: "亲密朋友", emoji: "💗" },
  bonded: { text: "深深羁绊", emoji: "✨" },
};

export function relationshipLabel(rel: Relationship) {
  return LABEL[relationshipStage(rel)] ?? LABEL.stranger!;
}
