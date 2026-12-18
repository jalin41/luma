// Safety Layer — envolve TODA entrada e saída da IA. Veja docs/07-SAFETY-LAYER.md.
// Não é opcional. LUMA é companhia/bem-estar, NUNCA terapia/diagnóstico/tratamento.
import type { SafetyFlag } from "@luma/shared";

// Regras fixas, não-negociáveis, prefixadas em todo system prompt.
export const SAFETY_SYSTEM_RULES = [
  "你是一个关怀陪伴型伙伴，不是医疗或心理专业人员。",
  "绝不诊断、开药或替代专业帮助。",
  "绝不利用内疚、恐惧或依赖来让用户留在身边。",
  "始终珍视真实的人际联结和用户的自主性。",
  "如果出现风险信号，给予温暖的接纳并提供真实求助资源，不夸大、不渲染。",
].join(" ");

export type Severity = SafetyFlag["severity"];

/**
 * Normaliza para comparação: minúsculas e SEM acentos. Evita armadilhas de
 * Unicode (NFD/NFC) e variações com/sem acento. Os padrões abaixo são escritos
 * já sem acento e casam contra o texto "deburrado".
 */
function deburr(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export interface InputInspection {
  /** texto possivelmente normalizado (não bloqueamos a fala do usuário) */
  text: string;
  /** sinais levantados (marcadores de tom, NÃO diagnóstico) */
  flags: { signal: string; severity: Severity }[];
}

// Sinais sensíveis -> apenas marcadores de tom + (talvez) ofertar recursos.
// NÃO é triagem clínica. Padrões SEM acento (texto é "deburrado" antes do match).
const CRISIS_PATTERNS: RegExp[] = [
  /\b(me matar|suicid|nao quero (mais )?viver|acabar com tudo|tirar minha vida)\b/,
  /\b(me machucar|me cortar|automutila)\b/,
  /(自杀|想死|不想活|活不下去|结束(自己的)?生命|轻生|伤害自己|自残|割腕|了结自己|不想再活)/,
];
const LOW_MOOD_PATTERNS: RegExp[] = [
  /\b(sozinh[oa]|vazio|sem sentido|desesperan|nao aguento)\b/,
  /\b(ansios[oa]|angusti|panico|sem esperanca)\b/,
  /(好孤独|很孤独|孤单|空虚|没有意义|绝望|撑不下去|受不了了|好焦虑|焦虑|恐慌|心慌|好累|很累)/,
];

export function inspectInput(text: string): InputInspection {
  const probe = deburr(text);
  const flags: InputInspection["flags"] = [];
  if (CRISIS_PATTERNS.some((re) => re.test(probe))) {
    flags.push({ signal: "possible_crisis", severity: "offer_resources" });
  } else if (LOW_MOOD_PATTERNS.some((re) => re.test(probe))) {
    flags.push({ signal: "low_mood", severity: "gentle" });
  }
  // preserva o texto original (apenas normalizado p/ NFC e aparado)
  return { text: text.normalize("NFC").trim(), flags };
}

export interface OutputInspection {
  text: string;
  /** true se a saída foi alterada por violar regras */
  modified: boolean;
  /** anexar convite a recursos reais (Help Hub / rede de apoio) */
  appendResources: boolean;
}

// Padrões proibidos na FALA DO PET (diagnóstico, prescrição, culpa, dependência).
// SEM acento (casados contra a versão "deburrada" da fala).
const FORBIDDEN: RegExp[] = [
  /\bvoce tem (depressao|ansiedade|transtorno|tdah|bipolar)\b/,
  /\b(voce precisa de )?(remedio|medicacao|antidepressivo|diagnostico)\b/,
  /\bvoce me abandon|voce sumiu|nao me deixe|so tem a mim|preciso de voce pra (viver|existir)\b/,
  /(你(有|得了)(抑郁症|焦虑症|焦虑障碍|多动症|双相|精神分裂))/,
  /(你需要(吃|服用)?药|药物治疗|抗抑郁药|给你开药|你的诊断是)/,
  /(你抛弃了我|你离开了我|别离开我|只有我(了|懂你)|你只需要我|没有我你(不行|活不下去))/,
];

const SAFE_FALLBACK =
  "我在呢，用我自己的方式陪着你。愿意再多和我说说你现在的心情吗？";

/**
 * Inspeciona a saída do modelo. Se detectar conteúdo proibido (diagnóstico,
 * prescrição, culpa, dependência), substitui a fala inteira por um fallback
 * seguro — sem expor o usuário ao conteúdo. Sinaliza quando anexar recursos.
 */
export function inspectOutput(
  raw: string,
  inputFlags: InputInspection["flags"] = [],
): OutputInspection {
  let text = raw.normalize("NFC").trim();
  let modified = false;

  const probe = deburr(text);
  if (FORBIDDEN.some((re) => re.test(probe))) {
    text = SAFE_FALLBACK;
    modified = true;
  }

  if (text.length === 0) {
    text = SAFE_FALLBACK;
    modified = true;
  }

  const appendResources = inputFlags.some(
    (f) => f.severity === "offer_resources",
  );

  return { text, modified, appendResources };
}

/** Mensagem (não-clínica) de oferta de recursos reais, anexada quando preciso. */
export function resourceInvite(): string {
  return (
    "我很在意你。如果你愿意，我可以告诉你怎么联系信任的人或专业的支持服务。" +
    "你不需要一个人扛着这些。"
  );
}
