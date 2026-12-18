// ChatService — orquestra o fluxo de conversa com a Safety Layer envolvendo a IA.
// Fluxo (docs/01-ARQUITETURA.md §4): inspectInput -> buildPrompt -> generate
// -> inspectOutput -> (anexa recursos se preciso).
import type {
  AIProvider,
  CharacterDef,
  GenerateRequest,
  PromptContext,
  ChatTurn,
} from "@luma/shared";
import { buildSystemPrompt } from "./prompt.js";
import {
  inspectInput,
  inspectOutput,
  resourceInvite,
} from "../safety/safety.js";

export interface ChatResult {
  reply: string;
  emotion: string;
  /** sinais levantados pela Safety Layer (para persistir como safety_flags) */
  flags: { signal: string; severity: string }[];
  /** se ofereceu recursos reais (Help Hub / rede de apoio) */
  offeredResources: boolean;
  /** erro do provider, quando a geração falhou e caiu no fallback */
  error?: string;
}

export interface TalkOptions {
  character: CharacterDef;
  context: PromptContext;
  history: ChatTurn[];
  userMessage: string;
  provider: AIProvider;
  temperature?: number;
  /** 流式输出时的增量回调（参数是累计到当前的完整文本） */
  onPartial?: (partial: string) => void;
}

export async function talkToPet(opts: TalkOptions): Promise<ChatResult> {
  const { character, context, history, userMessage, provider } = opts;

  // 1. Safety na entrada
  const input = inspectInput(userMessage);

  // 2. Monta prompt (persona + contexto + safety) e mensagens
  const system = buildSystemPrompt(character, context);
  const messages: ChatTurn[] = [
    ...history,
    { role: "user", content: input.text },
  ];

  // 3. Gera (provider pode ser Mock/Ollama/...) — 有 stream 且有回调时用流式
  const req: GenerateRequest = {
    system,
    context,
    messages,
    ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
  };
  let rawText = "";
  let emotion = "calm";
  let error: string | undefined;
  try {
    if (opts.onPartial && provider.stream) {
      let acc = "";
      for await (const chunk of provider.stream(req)) {
        acc += chunk;
        opts.onPartial(acc);
      }
      if (!acc.trim()) throw new Error("模型没有返回内容");
      rawText = acc;
    } else {
      const res = await provider.generate(req);
      rawText = res.text;
      if (res.emotion) emotion = res.emotion;
    }
  } catch (e) {
    rawText = "我现在脑子有点慢，但我还在这里陪着你。";
    error = e instanceof Error ? e.message : String(e);
  }

  // 4. Safety na saída
  const output = inspectOutput(rawText, input.flags);
  let reply = output.text;
  if (output.appendResources) {
    reply = `${reply}\n\n${resourceInvite()}`;
  }

  return {
    reply,
    emotion,
    flags: input.flags,
    offeredResources: output.appendResources,
    ...(error ? { error } : {}),
  };
}
