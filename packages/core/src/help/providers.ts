// Help Hub — recursos de ajuda por país (arquitetura de plugins).
// Veja docs/07-SAFETY-LAYER.md. Os dados são públicos e oficiais.
// IMPORTANTE: LUMA não é serviço de emergência; apenas aponta recursos reais.
import type { HelpProvider, HelpResource, ResourceKind } from "@luma/shared";

// --- Brasil ---
const BrazilProvider: HelpProvider = {
  country: "BR",
  countryName: "巴西",
  resources: [
    {
      id: "cvv",
      name: "CVV — 生命价值中心",
      kind: "crisis_line",
      phone: "188",
      url: "https://www.cvv.org.br/",
      description: "保密、免费的情绪支持与自杀预防热线。",
      availability: "每天 24 小时",
    },
    {
      id: "caps",
      name: "CAPS — 心理社会关怀中心",
      kind: "health",
      url: "https://www.gov.br/saude/pt-br",
      description: "通过 SUS 公共医疗系统提供的心理健康服务，可就近就诊。",
      availability: "工作时间（各机构不同）",
    },
    {
      id: "samu",
      name: "SAMU — 医疗急救",
      kind: "emergency",
      phone: "192",
      description: "危及生命的医疗紧急情况。",
      availability: "24 小时",
    },
    {
      id: "upa",
      name: "UPA — 紧急诊疗站",
      kind: "urgent_care",
      description: "SUS 的急诊服务，用于紧急情况。",
      availability: "24 小时",
    },
  ],
};

// --- China ---
const ChinaProvider: HelpProvider = {
  country: "CN",
  countryName: "中国",
  resources: [
    {
      id: "cn_12356",
      name: "12356 — 全国心理援助热线",
      kind: "crisis_line",
      phone: "12356",
      description: "全国统一心理援助热线，提供情绪支持与心理危机干预。",
      availability: "多数地区 24 小时（以当地为准）",
    },
    {
      id: "cn_bj_crisis",
      name: "北京心理危机研究与干预中心热线",
      kind: "crisis_line",
      phone: "010-82951332",
      description: "心理危机干预热线（北京回龙观医院）。",
      availability: "24 小时",
    },
    {
      id: "cn_emergency",
      name: "120 — 医疗急救",
      kind: "emergency",
      phone: "120",
      description: "危及生命的医疗紧急情况。",
      availability: "24 小时",
    },
    {
      id: "cn_police",
      name: "110 — 报警求助",
      kind: "emergency",
      phone: "110",
      description: "遇到紧急危险时报警求助。",
      availability: "24 小时",
    },
    {
      id: "findahelpline_cn",
      name: "Find A Helpline",
      kind: "crisis_line",
      url: "https://findahelpline.com/",
      description: "查找你所在国家/地区的免费情绪支持热线。",
      availability: "因国家/地区而异",
    },
  ],
};

// --- Genérico/internacional (fallback) ---
const GenericProvider: HelpProvider = {
  country: "INT",
  countryName: "国际",
  resources: [
    {
      id: "findahelpline",
      name: "Find A Helpline",
      kind: "crisis_line",
      url: "https://findahelpline.com/",
      description: "查找你所在国家/地区的免费情绪支持热线。",
      availability: "因国家/地区而异",
    },
  ],
};

const PROVIDERS: Record<string, HelpProvider> = {
  BR: BrazilProvider,
  CN: ChinaProvider,
  INT: GenericProvider,
};

/** Retorna o provedor de recursos do país (fallback internacional). */
export function getHelpProvider(country: string): HelpProvider {
  return PROVIDERS[country.toUpperCase()] ?? GenericProvider;
}

/** Filtra recursos por tipo (ex.: só linhas de crise). */
export function resourcesByKind(
  provider: HelpProvider,
  kind: ResourceKind,
): HelpResource[] {
  return provider.resources.filter((r) => r.kind === kind);
}

/** Linha(s) de crise priorizadas — usadas quando a Safety Layer pede recursos. */
export function crisisResources(country: string): HelpResource[] {
  const p = getHelpProvider(country);
  const crisis = resourcesByKind(p, "crisis_line");
  return crisis.length ? crisis : p.resources.slice(0, 1);
}
