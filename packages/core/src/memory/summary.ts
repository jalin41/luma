// 对话摘要 — 把较早的聊天轮次压缩成一段中文摘要，控制上下文长度与 token 成本。
// 纯函数：构造提示词 + 格式化轮次 + 清洗模型输出；调用 provider 在应用层完成。
import type { ChatTurn } from "@luma/shared";

/** 摘要用的 system prompt */
export function buildSummarySystemPrompt(): string {
  return [
    "你是一个对话摘要助手。请把下面这段用户与宠物的中文聊天记录压缩成一段简洁的中文摘要。",
    "要求：保留用户提到的个人信息、偏好、重要事件、情绪状态和未完成的约定；不要编造；不要评价；用第三人称陈述。",
    "只输出摘要正文，不要标题、不要列表、不要解释，150 字以内。",
  ].join("\n");
}

/** 把若干轮对话格式化成给摘要模型的文本 */
export function formatTurnsForSummary(turns: ChatTurn[], petName = "宠物"): string {
  return turns
    .filter((t) => t.role !== "system")
    .map((t) => `${t.role === "user" ? "用户" : petName}：${t.content}`)
    .join("\n");
}

/** 清洗模型返回的摘要：去代码围栏与多余空白，并限制最大长度 */
export function cleanSummary(raw: string): string {
  return raw
    .replace(/```[a-z]*\n?/gi, "")
    .replace(/```/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}
