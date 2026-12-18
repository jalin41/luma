// OpenAI-compatible provider — fala com gateways OpenAI-compatible (ex.: New API,
// vLLM, LM Studio, DeepSeek...) via /v1/chat/completions. Usa fetch nativo, sem SDK.
import type {
  AIProvider,
  ChatTurn,
  GenerateRequest,
  GenerateResponse,
} from "@luma/shared";

export interface OpenAICompatConfig {
  /** URL base do gateway, incluindo /v1 (ex.: http://host:3000/v1) */
  baseUrl?: string;
  /** token Bearer do gateway */
  apiKey?: string;
  /** id exato do modelo conforme /v1/models */
  model?: string;
  /** timeout por requisição (ms) */
  timeoutMs?: number;
}

export const DEFAULT_GATEWAY_TIMEOUT_MS = 90_000;

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  // 用户只填了 http://host:port 时自动补上 /v1（OpenAI 兼容接口的惯例路径）
  try {
    const u = new URL(trimmed);
    if (u.pathname === "" || u.pathname === "/") return `${trimmed}/v1`;
  } catch {
    /* 非法 URL 原样返回，让后续请求报错 */
  }
  return trimmed;
}

function toOpenAIMessages(req: GenerateRequest) {
  const msgs: { role: "system" | "user" | "assistant"; content: string }[] = [];
  if (req.system.trim()) msgs.push({ role: "system", content: req.system });
  for (const m of req.messages as ChatTurn[]) {
    if (!m.content || !m.content.trim()) continue;
    const role: "system" | "user" | "assistant" =
      m.role === "pet" ? "assistant" : m.role === "system" ? "system" : "user";
    msgs.push({ role, content: m.content });
  }
  return msgs;
}

function extractText(data: unknown): string {
  const choice = (
    data as {
      choices?: {
        message?: { content?: unknown; reasoning_content?: unknown };
      }[];
    }
  )?.choices?.[0];
  const msg = choice?.message;
  if (!msg) return "";
  const content = msg.content;
  if (typeof content === "string" && content.trim()) return content.trim();
  if (Array.isArray(content)) {
    const joined = content
      .map((part) =>
        part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
          ? (part as { text: string }).text
          : "",
      )
      .join("")
      .trim();
    if (joined) return joined;
  }
  // Alguns modelos de raciocínio devolvem o texto em reasoning_content quando
  // content vem vazio; usamos como fallback para a conversa não ficar muda.
  if (typeof msg.reasoning_content === "string" && msg.reasoning_content.trim()) {
    return msg.reasoning_content.trim();
  }
  return "";
}

function errorDetail(body: string): string {
  try {
    const j = JSON.parse(body) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof j.error === "string") return j.error;
    if (j.error && typeof j.error === "object" && typeof j.error.message === "string") {
      return j.error.message;
    }
    if (typeof j.message === "string") return j.message;
  } catch {
    /* não é JSON — usa o corpo cru resumido */
  }
  return body.slice(0, 200);
}

export class OpenAICompatProvider implements AIProvider {
  readonly id = "openai" as const;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(config: OpenAICompatConfig = {}) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl ?? "");
    this.apiKey = (config.apiKey ?? "").trim();
    this.model = (config.model ?? "").trim();
    this.timeoutMs = config.timeoutMs ?? DEFAULT_GATEWAY_TIMEOUT_MS;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) h.Authorization = `Bearer ${this.apiKey}`;
    return h;
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      return await fetch(url, { ...init, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private describeError(status: number, body: string): string {
    const detail = errorDetail(body);
    const suffix = detail ? `：${detail}` : "";
    if (status === 401) return "API Key 无效或未授权（401）" + suffix;
    if (status === 403) return "没有权限调用该模型（403）" + suffix;
    if (status === 404) return "接口路径或模型不存在（404）" + suffix;
    if (status === 429) return "请求过于频繁或额度不足（429）" + suffix;
    return `网关返回错误（${status}）` + suffix;
  }

  async isAvailable(): Promise<boolean> {
    if (!this.baseUrl) return false;
    try {
      const res = await this.fetchWithTimeout(`${this.baseUrl}/models`, {
        method: "GET",
        headers: this.headers(),
      });
      await res.text().catch(() => undefined);
      return res.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    if (!this.baseUrl) return [];
    const res = await this.fetchWithTimeout(`${this.baseUrl}/models`, {
      method: "GET",
      headers: this.headers(),
    });
    if (!res.ok) {
      throw new Error(this.describeError(res.status, await res.text().catch(() => "")));
    }
    const data = (await res.json()) as { data?: { id?: string }[] };
    return (data.data ?? [])
      .map((m) => m.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
  }

  async generate(req: GenerateRequest): Promise<GenerateResponse> {
    if (!this.baseUrl) throw new Error("尚未填写网关 Base URL");
    if (!this.model) throw new Error("尚未填写模型名称");
    let res: Response;
    try {
      res = await this.fetchWithTimeout(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          model: this.model,
          messages: toOpenAIMessages(req),
          stream: false,
          temperature: req.temperature ?? 0.8,
        }),
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        throw new Error(`请求超时（${Math.round(this.timeoutMs / 1000)} 秒）`);
      }
      throw new Error(`无法连接网关：${(e as Error).message}`);
    }
    const body = await res.text();
    if (!res.ok) throw new Error(this.describeError(res.status, body));
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      throw new Error("网关返回的不是有效 JSON");
    }
    const text = extractText(data);
    if (!text) throw new Error("模型返回了空内容");
    return { text };
  }
}
