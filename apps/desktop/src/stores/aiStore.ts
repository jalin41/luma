// AI store — escolha do provider de IA (Mock offline, Ollama local ou gateway
// OpenAI-compatible, ex.: New API) + modelo. Persistido via kv. O resolvedor
// faz fallback automático para o Mock quando o provider escolhido está offline,
// para o chat nunca quebrar.
import { create } from "zustand";
import {
  MockProvider,
  LocalOllamaProvider,
  OpenAICompatProvider,
  normalizeBaseUrl,
} from "@luma/core";
import type { AIProvider, PromptContext } from "@luma/shared";
import { kvGet, kvSet } from "../repositories";

const LS_KEY = "luma.ai";

export type AIMode = "mock" | "ollama" | "gateway";

interface Persisted {
  mode: AIMode;
  /** Ollama local */
  baseUrl: string;
  model: string;
  /** gateway OpenAI-compatible (New API etc.) */
  gatewayUrl: string;
  gatewayKey: string;
  gatewayModel: string;
}

const DEFAULTS: Persisted = {
  mode: "mock",
  baseUrl: "http://localhost:11434",
  model: "phi3:mini",
  gatewayUrl: "",
  gatewayKey: "",
  gatewayModel: "deepseek-v4.1-flash",
};

function load(): Persisted {
  try {
    const raw = kvGet(LS_KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Persisted>) };
  } catch {
    /* ignore */
  }
  return DEFAULTS;
}

function snapshot(s: Persisted): Persisted {
  return {
    mode: s.mode,
    baseUrl: s.baseUrl,
    model: s.model,
    gatewayUrl: s.gatewayUrl,
    gatewayKey: s.gatewayKey,
    gatewayModel: s.gatewayModel,
  };
}

function persist(p: Persisted) {
  kvSet(LS_KEY, JSON.stringify(snapshot(p)));
}

const mock = new MockProvider();

export type AIStatus = "unknown" | "checking" | "online" | "offline";

interface AIStore extends Persisted {
  status: AIStatus;
  /** mensagem de diagnóstico do último teste do gateway */
  gatewayNote: string;
  /** resultado do último "测试对话" do gateway */
  gatewayTest: string;
  /** tags de modelos instalados no Ollama (Model Manager) */
  installed: string[];
  /** ids de modelos devolvidos pelo gateway (/models) */
  gatewayModels: string[];
  /** RAM total detectada em GB (navigator.deviceMemory; fallback 8) */
  ramGb: number;
  setMode: (mode: AIMode) => void;
  setBaseUrl: (url: string) => void;
  setModel: (model: string) => void;
  setGatewayUrl: (url: string) => void;
  setGatewayKey: (key: string) => void;
  setGatewayModel: (model: string) => void;
  /** testa conexão com o Ollama e atualiza o status */
  checkOllama: () => Promise<boolean>;
  /** lê os modelos instalados (/api/tags) e atualiza `installed` */
  refreshModels: () => Promise<void>;
  /** testa o gateway (/models), atualiza a lista de modelos e o status */
  checkGateway: () => Promise<boolean>;
  /** lê os modelos do gateway (/models) e devolve os ids */
  refreshGatewayModels: () => Promise<string[]>;
  /** envia uma mensagem curta de teste ao gateway e mostra a resposta ou o erro */
  testGatewayChat: () => Promise<void>;
  /**
   * Devolve o provider a usar agora. Se o provider escolhido estiver offline,
   * cai no Mock automaticamente (o chat nunca quebra).
   */
  resolveProvider: () => Promise<AIProvider>;
}

/** RAM aproximada do dispositivo (Chromium expõe deviceMemory; senão 8). */
function detectRamGb(): number {
  const dm = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  return typeof dm === "number" && dm > 0 ? dm : 8;
}

export const useAiStore = create<AIStore>((set, get) => ({
  ...load(),
  status: "unknown",
  gatewayNote: "",
  gatewayTest: "",
  installed: [],
  gatewayModels: [],
  ramGb: detectRamGb(),

  setMode: (mode) => {
    persist({ ...get(), mode });
    set({ mode, status: "unknown", gatewayNote: "" });
    if (mode === "ollama") void get().checkOllama();
    if (mode === "gateway") void get().checkGateway();
  },

  setBaseUrl: (baseUrl) => {
    persist({ ...get(), baseUrl });
    set({ baseUrl });
  },

  setModel: (model) => {
    persist({ ...get(), model });
    set({ model });
  },

  setGatewayUrl: (gatewayUrl) => {
    persist({ ...get(), gatewayUrl });
    set({ gatewayUrl, gatewayNote: "", gatewayTest: "" });
  },

  setGatewayKey: (gatewayKey) => {
    persist({ ...get(), gatewayKey });
    set({ gatewayKey, gatewayNote: "", gatewayTest: "" });
  },

  setGatewayModel: (gatewayModel) => {
    persist({ ...get(), gatewayModel });
    set({ gatewayModel, gatewayNote: "", gatewayTest: "" });
  },

  checkOllama: async () => {
    set({ status: "checking" });
    const { baseUrl, model } = get();
    const provider = new LocalOllamaProvider({ baseUrl, model });
    const ok = await provider.isAvailable();
    set({ status: ok ? "online" : "offline" });
    if (ok) void get().refreshModels();
    return ok;
  },

  refreshModels: async () => {
    try {
      const res = await fetch(`${get().baseUrl}/api/tags`);
      if (!res.ok) return;
      const data = (await res.json()) as { models?: { name: string }[] };
      const tags = (data.models ?? []).map((m) => m.name);
      set({ installed: tags });
    } catch {
      /* offline — mantém lista atual */
    }
  },

  refreshGatewayModels: async () => {
    const { gatewayUrl, gatewayKey } = get();
    const base = normalizeBaseUrl(gatewayUrl);
    if (!base) return [];
    try {
      const headers: Record<string, string> = {};
      if (gatewayKey.trim()) headers.Authorization = `Bearer ${gatewayKey.trim()}`;
      const res = await fetch(`${base}/models`, { headers });
      if (!res.ok) return [];
      const data = (await res.json()) as { data?: { id?: string }[] };
      const ids = (data.data ?? [])
        .map((m) => m.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
        .sort((a, b) => a.localeCompare(b));
      set({ gatewayModels: ids });
      return ids;
    } catch {
      return [];
    }
  },

  checkGateway: async () => {
    set({ status: "checking", gatewayNote: "" });
    const { gatewayUrl, gatewayKey, gatewayModel } = get();
    if (!gatewayUrl.trim()) {
      set({ status: "offline", gatewayNote: "请先填写网关 Base URL（通常以 /v1 结尾）" });
      return false;
    }
    const provider = new OpenAICompatProvider({
      baseUrl: gatewayUrl,
      apiKey: gatewayKey,
      model: gatewayModel,
    });
    const ok = await provider.isAvailable();
    if (!ok) {
      set({
        status: "offline",
        gatewayNote: "连接失败：请检查地址、网络，或确认 API Key 是否正确（/models 返回非 200）",
      });
      return false;
    }
    const models = await get().refreshGatewayModels();
    const wanted = gatewayModel.trim();
    const missing = wanted.length > 0 && models.length > 0 && !models.includes(wanted);
    set({
      status: "online",
      gatewayNote: missing
        ? `已连接，但模型列表中没有「${wanted}」，请从列表里选择准确的模型 id（共 ${models.length} 个模型）`
        : models.length > 0
          ? `已连接 · 网关可用模型 ${models.length} 个`
          : "已连接（未能读取模型列表，请手动填写模型 id）",
    });
    return true;
  },

  testGatewayChat: async () => {
    set({ gatewayTest: "测试中……" });
    const { gatewayUrl, gatewayKey, gatewayModel } = get();
    const provider = new OpenAICompatProvider({
      baseUrl: gatewayUrl,
      apiKey: gatewayKey,
      model: gatewayModel,
    });
    try {
      const res = await provider.generate({
        system: "你是一个测试助手。请用中文简短回复。",
        context: {} as PromptContext,
        messages: [{ role: "user", content: "你好，请只回复“连接成功”。" }],
      });
      set({ gatewayTest: `✓ 模型回复：${res.text.slice(0, 160)}` });
    } catch (e) {
      set({ gatewayTest: `✗ 调用失败：${e instanceof Error ? e.message : String(e)}` });
    }
  },

  resolveProvider: async () => {
    const { mode, baseUrl, model, gatewayUrl, gatewayKey, gatewayModel } = get();
    if (mode === "mock") return mock;
    if (mode === "gateway") {
      // 不先探测 /models：直接尝试对话，失败时由 chatService 返回具体错误
      // 并在聊天界面展示（有些网关的令牌没有 /models 权限）。
      if (!normalizeBaseUrl(gatewayUrl) || !gatewayModel.trim()) return mock;
      return new OpenAICompatProvider({
        baseUrl: gatewayUrl,
        apiKey: gatewayKey,
        model: gatewayModel,
      });
    }
    const provider = new LocalOllamaProvider({ baseUrl, model });
    const ok = await provider.isAvailable();
    set({ status: ok ? "online" : "offline" });
    return ok ? provider : mock; // fallback gentil
  },
}));
