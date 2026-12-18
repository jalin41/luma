// MockProvider — provider de IA sem modelo (dev/test e fallback offline).
// Gera respostas plausíveis a partir da persona/contexto, respeitando o tom.
// Veja docs/01-ARQUITETURA.md (AI Providers) e docs/06-MEMORY-ENGINE.md.
import type {
  AIProvider,
  GenerateRequest,
  GenerateResponse,
} from "@luma/shared";

function lastUserMessage(req: GenerateRequest): string {
  for (let i = req.messages.length - 1; i >= 0; i--) {
    if (req.messages[i]!.role === "user") return req.messages[i]!.content;
  }
  return "";
}

// Banco de respostas por intenção, no tom acolhedor do LUMA (sem culpa).
const REPLIES = {
  greeting: ["嗨！很高兴在这里见到你。🌙", "你来啦！我一直在小角落等你呢。"],
  feeling_bad: [
    "今天过得这么辛苦，我有点心疼。我就在这儿陪你，不着急。",
    "难熬的日子总会有的。和我一起深呼吸一下？你不是一个人。",
  ],
  feeling_good: ["看到你这样真好！快告诉我是什么让今天变得这么好。", "你开心的时候，我也浑身发光。🌟"],
  question: ["嗯，这个问题不错。你觉得呢？", "我喜欢和你一起想这些问题。"],
  default: ["我在呢，听着呢。", "再多和我说说？", "能和你聊天真好。"],
};

function pick(arr: string[], seed: number): string {
  return arr[seed % arr.length]!;
}

function classify(text: string): keyof typeof REPLIES {
  const t = text.toLowerCase();
  if (/\b(oi|ol[áa]|ei|bom dia|boa (tarde|noite))\b/.test(t) || /(你好|嗨|哈喽|早上好|早安|晚上好|中午好)/.test(t))
    return "greeting";
  if (/\b(triste|mal|cansad|difícil|p[ée]ssimo|sozinh|ansios)\b/.test(t) || /(难过|伤心|不开心|好累|累了|难受|糟糕|焦虑|孤独|孤单|想哭|心情不好|压力好大)/.test(t))
    return "feeling_bad";
  if (/\b(feliz|bem|[óo]timo|incr[íi]vel|alegr|content)\b/.test(t) || /(开心|高兴|真好|太棒|很好|兴奋|快乐|幸福|不错)/.test(t))
    return "feeling_good";
  if (/[?？]\s*$/.test(text)) return "question";
  return "default";
}

export class MockProvider implements AIProvider {
  readonly id = "mock" as const;

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async generate(req: GenerateRequest): Promise<GenerateResponse> {
    const userMsg = lastUserMessage(req);
    const kind = classify(userMsg);
    const seed = userMsg.length + req.messages.length;
    const emotionByKind: Record<string, string> = {
      greeting: "happy",
      feeling_bad: "comfort",
      feeling_good: "happy",
      question: "curious",
      default: "calm",
    };
    return {
      text: pick(REPLIES[kind], seed),
      emotion: emotionByKind[kind] ?? "calm",
    };
  }
}
