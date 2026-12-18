// Renderizador de pet PURO (sem framework): gera SVG + classe de animação a
// partir do estado sensorial. Reutilizado por Desktop (Tauri/React) e Web (Next).
// Veja docs/09-ARTE.md. Estilo: kawaii vetorial (soft).
//
// Cada personagem tem: (1) silhueta + traços CARACTERÍSTICOS da categoria
// (dragão tem chifres/asas, ET antenas, animal orelhas...) e (2) uma COR ÚNICA
// derivada do id — então dois personagens da mesma categoria não ficam iguais.
import type {
  CharacterDef,
  SensorySignals,
  LifeStage,
  EvolutionBranch,
} from "@luma/shared";

export type PetAnimation = SensorySignals["animation"];

/** 表情/动作集合：5 个基础状态 + 更多用于互动反馈与待机小动作的表情 */
export type PetExpression =
  | PetAnimation
  | "play"
  | "love"
  | "excited"
  | "wink"
  | "shy"
  | "dizzy"
  | "eat"
  | "drink"
  | "bathe";

/** Mapa estado -> classe CSS de animação (definida em PET_ANIMATION_CSS). */
export const ANIMATION_CLASS: Record<PetExpression, string> = {
  idle: "luma-breathe",
  happy: "luma-hop",
  curious: "luma-sway",
  comfort: "luma-breathe",
  sleep: "luma-snooze",
  play: "luma-act-play",
  love: "luma-love-sway",
  excited: "luma-excited",
  wink: "luma-wink-tilt",
  shy: "luma-shy-squish",
  dizzy: "luma-dizzy-wobble",
  eat: "luma-act-eat",
  drink: "luma-act-drink",
  bathe: "luma-act-bathe",
};

/** CSS das animações (injete uma vez no app). Respeita prefers-reduced-motion. */
export const PET_ANIMATION_CSS = `
.luma-breathe{animation:luma-breathe 3.4s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.04,.97)}}
.luma-hop{animation:luma-hop .7s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-hop{0%,100%{transform:translateY(0) scale(1,1)}30%{transform:translateY(-18px) scale(.96,1.05)}60%{transform:translateY(0) scale(1.08,.92)}}
.luma-sway{animation:luma-sway 4s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-sway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
.luma-snooze{animation:luma-snooze 4s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-snooze{0%,100%{transform:scale(1,1) translateY(0)}50%{transform:scale(1.05,.95) translateY(3px)}}
.luma-play-bounce{animation:luma-play-bounce .9s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-play-bounce{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-10px) rotate(-5deg)}50%{transform:translateY(0) scale(1.06,.94)}75%{transform:translateY(-10px) rotate(5deg)}}
.luma-love-sway{animation:luma-love-sway 1.8s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-love-sway{0%,100%{transform:scale(1) rotate(-3deg)}50%{transform:scale(1.06) rotate(3deg)}}
.luma-excited{animation:luma-excited .6s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-excited{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-12px) scale(1.05)}}
.luma-wink-tilt{animation:luma-wink-tilt 1.4s ease-in-out infinite;transform-origin:50% 90%}
@keyframes luma-wink-tilt{0%,100%{transform:rotate(-5deg) translateY(0)}50%{transform:rotate(5deg) translateY(-4px)}}
.luma-shy-squish{animation:luma-shy-squish 1.6s ease-in-out infinite;transform-origin:50% 95%}
@keyframes luma-shy-squish{0%,100%{transform:scale(1,1)}50%{transform:scale(1.05,.93)}}
.luma-dizzy-wobble{animation:luma-dizzy-wobble .8s linear infinite;transform-origin:50% 60%}
@keyframes luma-dizzy-wobble{0%{transform:rotate(0)}25%{transform:rotate(10deg)}75%{transform:rotate(-10deg)}100%{transform:rotate(0)}}
.luma-act-play .luma-actor{animation:luma-play-bounce .9s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 92%}
.luma-act-eat .luma-actor{animation:luma-eat-lean 1.8s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 96%}
@keyframes luma-eat-lean{0%,100%{transform:rotate(0deg) translateY(0) scale(1,1)}25%,55%{transform:rotate(2deg) translateY(6px) scale(1.04,.93)}}
.luma-act-drink .luma-actor{animation:luma-sip-bob 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 94%}
@keyframes luma-sip-bob{0%,100%{transform:rotate(0deg) translateY(0)}28%,55%{transform:rotate(2deg) translateY(1px) scale(1.01,.98)}}
.luma-act-bathe .luma-actor{animation:luma-bathe 1.2s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 92%}
@keyframes luma-bathe{0%,100%{transform:scale(1,1) rotate(-2.5deg)}50%{transform:scale(1.04,.96) rotate(2.5deg)}}
.luma-mouth-chew{animation:luma-mouth-chew .45s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 15%}
@keyframes luma-mouth-chew{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.5)}}
.luma-bite{animation:luma-bite 2.4s ease-in infinite;transform-box:fill-box;transform-origin:center}
@keyframes luma-bite{0%,55%{opacity:1;transform:scale(1)}70%,85%{opacity:0;transform:scale(.2)}100%{opacity:1;transform:scale(1)}}
.luma-spoon{animation:luma-spoon 1.8s ease-in-out infinite;transform-box:fill-box;transform-origin:70% 85%}
@keyframes luma-spoon{0%,15%{transform:translate(0,0) rotate(0deg)}45%,60%{transform:translate(-22px,-26px) rotate(-16deg)}75%,100%{transform:translate(0,0) rotate(0deg)}}
.luma-cup{animation:luma-cup-sip 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:75% 95%}
@keyframes luma-cup-sip{0%,12%{transform:translate(0,0) rotate(0deg)}30%{transform:translate(-7px,-12px) rotate(-26deg)}50%{transform:translate(-7px,-12px) rotate(-38deg)}68%,100%{transform:translate(0,0) rotate(0deg)}}
.luma-water{animation:luma-water 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
@keyframes luma-water{0%,22%{transform:scaleY(1)}38%{transform:scaleY(.72)}52%{transform:scaleY(.5)}70%,100%{transform:scaleY(1)}}
.luma-bub{animation:luma-bub 2.2s ease-in infinite;transform-box:fill-box;transform-origin:center}
@keyframes luma-bub{0%{transform:translateY(6px) scale(.7);opacity:0}25%{opacity:.9}100%{transform:translateY(-30px) scale(1.1);opacity:0}}
.luma-drop{animation:luma-drop 1.4s linear infinite;transform-box:fill-box;transform-origin:center}
@keyframes luma-drop{0%{transform:translateY(0);opacity:0}20%{opacity:.9}100%{transform:translateY(26px);opacity:0}}
.luma-ball{animation:luma-ball-bounce .9s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
@keyframes luma-ball-bounce{0%,100%{transform:translate(0,0) scale(1,1)}25%{transform:translate(-5px,-16px) scale(.96,1.04)}50%{transform:translate(-10px,0) scale(1.08,.9)}75%{transform:translate(-5px,-11px) scale(.97,1.03)}}
.luma-blink{animation:luma-blink 4.5s infinite;transform-origin:center}
@keyframes luma-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@media (prefers-reduced-motion: reduce){
  .luma-breathe,.luma-hop,.luma-sway,.luma-snooze,.luma-play-bounce,.luma-love-sway,.luma-excited,.luma-wink-tilt,.luma-shy-squish,.luma-dizzy-wobble,.luma-actor,.luma-actor *,.luma-mouth-chew,.luma-bite,.luma-spoon,.luma-cup,.luma-water,.luma-bub,.luma-drop,.luma-ball,.luma-blink{animation:none!important}
}
`;

// ----------------------------------------------------------------------------
// COR — base por categoria (HSL) + variação única por personagem (id)
// ----------------------------------------------------------------------------

/** Matiz/saturação/luz base por categoria. A matiz varia por personagem. */
const CATEGORY_HSL: Record<string, { h: number; s: number; l: number; range: number }> = {
  star: { h: 45, s: 100, l: 68, range: 25 },
  slime: { h: 152, s: 60, l: 60, range: 60 },
  animal: { h: 28, s: 80, l: 72, range: 50 },
  plant: { h: 96, s: 55, l: 60, range: 40 },
  cloud: { h: 222, s: 55, l: 85, range: 30 },
  robot: { h: 222, s: 15, l: 72, range: 200 },
  ghost: { h: 260, s: 50, l: 86, range: 40 },
  dragon: { h: 8, s: 80, l: 70, range: 180 },
  alien: { h: 122, s: 60, l: 70, range: 80 },
  mushroom: { h: 0, s: 70, l: 78, range: 30 },
  magical: { h: 285, s: 65, l: 75, range: 60 },
  monster: { h: 210, s: 60, l: 68, range: 200 },
  "pixel-mascot": { h: 45, s: 90, l: 65, range: 200 },
  "minimal-mascot": { h: 222, s: 10, l: 84, range: 200 },
};

function hashId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hsl(h: number, s: number, l: number): string {
  return `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;
}

/** Cores [claro, escuro, contorno] únicas do personagem (variação por id). */
function characterColors(def: CharacterDef): [string, string, string] {
  const base = CATEGORY_HSL[def.category] ?? CATEGORY_HSL.star!;
  const r = hashId(def.id);
  // desloca a matiz dentro do "range" da categoria (centrado), determinístico
  const shift = (r % (base.range + 1)) - base.range / 2;
  const h = base.h + shift;
  // leve variação de saturação/luz para diferenciar ainda mais
  const s = Math.max(12, Math.min(100, base.s + ((r >> 8) % 16) - 8));
  const l = base.l;
  return [hsl(h, s, l + 8), hsl(h, s, l - 10), hsl(h, Math.min(100, s + 10), l - 30)];
}

interface FaceParts {
  eyes: string;
  mouth: string;
  extra: string;
}

function faceFor(state: PetExpression, ink = "#3a2d12", limbless = false): FaceParts {
  switch (state) {
    case "happy":
    case "excited":
      return {
        eyes: `<path d="M44 58 Q49 52 54 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M66 58 Q71 52 76 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        mouth: `<path d="M53 67 Q60 76 67 67 Z" fill="#7a3b3b"/>`,
        extra:
          state === "excited"
            ? `<text x="12" y="44" font-size="13" fill="#ffe08a">✦</text><text x="92" y="42" font-size="13" fill="#ffe08a">✦</text>`
            : "",
      };
    case "sleep":
      return {
        eyes: `<path d="M44 59 Q49 63 54 59" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M66 59 Q71 63 76 59" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
        mouth: `<circle cx="60" cy="70" r="3" fill="#7a3b3b" opacity=".5"/>`,
        extra: `<text x="84" y="40" font-size="16" fill="#cdbff5">z</text>`,
      };
    case "curious":
      return {
        eyes: `<g class="luma-blink"><circle cx="51" cy="58" r="6.5" fill="${ink}"/><circle cx="73" cy="58" r="6.5" fill="${ink}"/><circle cx="53" cy="57" r="2" fill="#fff"/><circle cx="75" cy="57" r="2" fill="#fff"/></g>`,
        mouth: `<circle cx="60" cy="69" r="3" fill="#7a3b3b"/>`,
        extra: `<text x="84" y="36" font-size="14" fill="#cdbff5" font-weight="700">?</text>`,
      };
    case "play":
      return {
        eyes: `<path d="M45 53 L54 58 L45 63" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M75 53 L66 58 L75 63" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
        mouth: `<path d="M52 66 Q60 79 68 66 Z" fill="#7a3b3b"/>`,
        extra:
          `<text x="82" y="34" font-size="12" fill="#ffe08a">✦</text>` +
          `<g class="luma-ball"><circle cx="98" cy="94" r="7.5" fill="#ff8fb8" stroke="#c95f8f" stroke-width="2"/><path d="M91 92 Q98 96 105 92" stroke="#c95f8f" stroke-width="1.5" fill="none"/><circle cx="95.5" cy="90.5" r="1.8" fill="#fff" opacity=".85"/></g>`,
      };
    case "eat":
      return {
        eyes: `<path d="M44 58 Q49 52 54 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M66 58 Q71 52 76 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        mouth: `<g class="luma-mouth-chew"><path d="M53 66 Q60 77 67 66 Z" fill="#7a3b3b"/><path d="M57 71 Q60 74 63 71" stroke="#ff9aa2" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`,
        extra:
          `<text x="82" y="34" font-size="11" fill="#ffe08a">✦</text>` +
          `<g>` +
          // 无手角色（幽灵/史莱姆等）：碗放在身前地上，宠物身体前倾低头吃，不需要勺子
          (limbless
            ? `<path d="M36 99 Q40 114 60 114 Q80 114 84 99 Z" fill="#f3d5a8" stroke="#a97b52" stroke-width="2.4" stroke-linejoin="round"/>` +
              `<ellipse cx="60" cy="99" rx="24" ry="5.5" fill="#ffe9c4" stroke="#a97b52" stroke-width="2.4"/>` +
              `<path d="M42 98 Q60 83 78 98 Z" fill="#fffaf0" stroke="#d9bf98" stroke-width="1.4"/>` +
              `<circle class="luma-bite" cx="52" cy="93" r="2.6" fill="#f7c873" style="animation-delay:0s"/>` +
              `<circle class="luma-bite" cx="60" cy="90" r="2.8" fill="#ffd98a" style="animation-delay:.35s"/>` +
              `<circle class="luma-bite" cx="68" cy="93" r="2.5" fill="#f7c873" style="animation-delay:.7s"/>`
            : // 有手的 Q 版角色：拿勺子舀饭送到嘴边
              `<path d="M36 96 Q40 111 60 111 Q80 111 84 96 Z" fill="#f3d5a8" stroke="#a97b52" stroke-width="2.4" stroke-linejoin="round"/>` +
              `<ellipse cx="60" cy="96" rx="24" ry="5.5" fill="#ffe9c4" stroke="#a97b52" stroke-width="2.4"/>` +
              `<path d="M42 95 Q60 80 78 95 Z" fill="#fffaf0" stroke="#d9bf98" stroke-width="1.4"/>` +
              `<circle class="luma-bite" cx="52" cy="90" r="2.6" fill="#f7c873" style="animation-delay:0s"/>` +
              `<circle class="luma-bite" cx="60" cy="87" r="2.8" fill="#ffd98a" style="animation-delay:.35s"/>` +
              `<circle class="luma-bite" cx="68" cy="90" r="2.5" fill="#f7c873" style="animation-delay:.7s"/>` +
              `<g class="luma-spoon">` +
              `<path d="M86 98 L76 74" stroke="#c9d6e6" stroke-width="3" stroke-linecap="round"/>` +
              `<ellipse cx="86" cy="98" rx="6.5" ry="4.5" fill="#e6eef8" stroke="#a9bbd0" stroke-width="1.6" transform="rotate(-20 86 98)"/>` +
              `<circle cx="86" cy="97" r="2.2" fill="#ffd98a"/>` +
              `</g>`) +
          `</g>`,
      };
    case "drink":
      return {
        eyes: `<path d="M44 58 Q49 52 54 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M66 58 Q71 52 76 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        mouth: `<circle cx="60" cy="69" r="3.2" fill="#7a3b3b"/>`,
        extra:
          // 无手角色：杯子放在旁边不动，吸管连到嘴边，自己凑过去吸；有手角色：举起杯子喝
          (limbless
            ? `<g>` +
              `<path d="M78 84 L64 70" stroke="#ff9ec7" stroke-width="2.8" stroke-linecap="round"/>` +
              `<rect x="70" y="83" width="18" height="20" rx="4" fill="#eaf6ff" stroke="#6f9fd6" stroke-width="2.2"/>` +
              `<rect class="luma-water" x="72" y="89" width="14" height="12" rx="2.5" fill="#6fc3ff"/>` +
              `<path d="M74 86 L74 100" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>` +
              `<path d="M86 90 L86 98" stroke="#bfe3ff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>` +
              `</g>` +
              `<circle class="luma-bub" cx="66" cy="64" r="1.8" fill="#bfe8ff"/>` +
              `<circle class="luma-bub" cx="72" cy="60" r="1.4" fill="#d8f1ff" style="animation-delay:.5s"/>`
            : `<g class="luma-cup">` +
              `<path d="M88 66 L82 54" stroke="#ff9ec7" stroke-width="2.8" stroke-linecap="round"/>` +
              `<rect x="78" y="64" width="18" height="24" rx="4" fill="#eaf6ff" stroke="#6f9fd6" stroke-width="2.2"/>` +
              `<rect class="luma-water" x="80" y="71" width="14" height="15" rx="2.5" fill="#6fc3ff"/>` +
              `<path d="M82 67 L82 85" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>` +
              `<path d="M96 72 L96 82" stroke="#bfe3ff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>` +
              `</g>` +
              `<circle class="luma-bub" cx="86" cy="62" r="1.8" fill="#bfe8ff"/>` +
              `<circle class="luma-bub" cx="92" cy="60" r="1.4" fill="#d8f1ff" style="animation-delay:.5s"/>`),
      };
    case "bathe":
      return {
        eyes: `<path d="M44 58 Q49 52 54 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M66 58 Q71 52 76 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        mouth: `<path d="M55 68 Q60 74 65 68" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
        extra:
          `<g>` +
          `<circle cx="46" cy="34" r="7" fill="#fff" opacity=".92"/>` +
          `<circle cx="56" cy="29" r="8" fill="#fff" opacity=".95"/>` +
          `<circle cx="67" cy="31" r="7" fill="#fff" opacity=".92"/>` +
          `<circle cx="75" cy="36" r="5" fill="#fff" opacity=".88"/>` +
          `<circle class="luma-drop" cx="38" cy="20" r="2.4" fill="#7cc4ff"/>` +
          `<circle class="luma-drop" cx="60" cy="14" r="2.2" fill="#8fd0ff" style="animation-delay:.45s"/>` +
          `<circle class="luma-drop" cx="82" cy="18" r="2.4" fill="#7cc4ff" style="animation-delay:.8s"/>` +
          `<circle class="luma-bub" cx="24" cy="66" r="5" fill="#bfe6ff" opacity=".88"/>` +
          `<circle class="luma-bub" cx="96" cy="60" r="4.2" fill="#bfe6ff" opacity=".88" style="animation-delay:.7s"/>` +
          `<circle class="luma-bub" cx="30" cy="82" r="3" fill="#d6f0ff" opacity=".88" style="animation-delay:1.1s"/>` +
          `<circle class="luma-bub" cx="92" cy="82" r="3.4" fill="#d6f0ff" opacity=".88" style="animation-delay:.35s"/>` +
          `<path d="M60 10 l2.4 4.8 4.8 1 -3.4 3.4 1 4.8 -4.8 -2.4 -4.8 2.4 1 -4.8 -3.4 -3.4 4.8 -1 Z" fill="#ffe08a" opacity=".95"/>` +
          `</g>`,
      };
    case "love":
      return {
        eyes: `<text x="40" y="65" font-size="17" fill="#ff6b9a">♥</text><text x="62" y="65" font-size="17" fill="#ff6b9a">♥</text>`,
        mouth: `<path d="M54 68 Q60 75 66 68" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
        extra: `<text x="84" y="34" font-size="12" fill="#ff9ec7">♥</text><text x="24" y="36" font-size="9" fill="#ff9ec7">♥</text>`,
      };
    case "wink":
      return {
        eyes: `<g class="luma-blink"><circle cx="49" cy="58" r="6.5" fill="${ink}"/><circle cx="51" cy="56" r="2" fill="#fff"/></g><path d="M66 58 Q71 52 76 58" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        mouth: `<path d="M53 68 Q56.5 73 60 68 Q63.5 73 67 68" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
        extra: `<text x="82" y="38" font-size="11" fill="#ffe08a">✦</text>`,
      };
    case "shy":
      return {
        eyes: `<path d="M44 60 Q49 55 54 60" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M66 60 Q71 55 76 60" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
        mouth: `<path d="M55 69 Q57.5 66 60 69 Q62.5 72 65 69" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
        extra: `<path d="M28 70 l4 -5 M33 71 l4 -5 M84 70 l4 -5 M89 71 l4 -5" stroke="#ff8fb3" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
      };
    case "dizzy":
      return {
        eyes: `<path d="M45 54 L54 63 M54 54 L45 63" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M66 54 L75 63 M75 54 L66 63" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        mouth: `<path d="M54 70 Q57 66 60 70 Q63 74 66 70" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
        extra: `<text x="84" y="38" font-size="12" fill="#cdbff5">✦</text>`,
      };
    default: // idle, comfort
      return {
        eyes: `<g class="luma-blink"><circle cx="49" cy="58" r="6.5" fill="${ink}"/><circle cx="71" cy="58" r="6.5" fill="${ink}"/><circle cx="51" cy="56" r="2" fill="#fff"/><circle cx="73" cy="56" r="2" fill="#fff"/></g>`,
        mouth: `<path d="M55 68 Q60 73 65 68" stroke="${ink}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
        extra: "",
      };
  }
}

/** Silhueta do corpo por categoria (path SVG em viewBox 0 0 120 120). */
function bodyPath(category: string): string {
  switch (category) {
    case "star":
    case "pixel-mascot":
      return `M60 14 L74 46 L108 50 L82 73 L90 107 L60 88 L30 107 L38 73 L12 50 L46 46 Z`;
    case "slime":
      return `M22 86 Q18 44 60 40 Q102 44 98 86 Q98 100 60 100 Q22 100 22 86 Z`;
    case "cloud":
      return `M30 78 Q20 78 22 66 Q14 58 26 52 Q28 38 46 42 Q54 30 70 40 Q92 36 92 56 Q104 60 96 74 Q98 86 82 84 Q60 92 30 78 Z`;
    case "ghost":
      return `M30 60 Q30 28 60 28 Q90 28 90 60 L90 96 L80 88 L70 96 L60 88 L50 96 L40 88 L30 96 Z`;
    case "alien":
      // cabeça grande e oval (vibe ET)
      return `M60 30 Q92 30 92 64 Q92 100 60 102 Q28 100 28 64 Q28 30 60 30 Z`;
    case "robot":
      // corpo com cantos arredondados (lata)
      return `M30 40 Q30 34 36 34 L84 34 Q90 34 90 40 L90 96 Q90 102 84 102 L36 102 Q30 102 30 96 Z`;
    case "dragon":
    case "monster":
      // corpo robusto com barriga
      return `M28 64 Q28 36 60 36 Q92 36 92 64 Q92 102 60 102 Q28 102 28 64 Z`;
    default: // blob arredondado padrão (plant, etc.)
      return `M26 70 Q26 36 60 34 Q94 36 94 70 Q94 102 60 102 Q26 102 26 70 Z`;
  }
}

/**
 * Traços característicos por categoria. Retorna SVG desenhado ATRÁS (`behind`,
 * ex.: orelhas, asas, antenas) e NA FRENTE (`front`, ex.: barriga, manchas).
 * `c1` é a cor escura do corpo (para os apêndices casarem). `stroke` o contorno.
 */
function categoryFeatures(
  category: string,
  c0: string,
  c1: string,
  stroke: string,
): { behind: string; front: string } {
  const sw = `stroke="${stroke}" stroke-width="3" stroke-linejoin="round"`;
  switch (category) {
    case "animal":
      return {
        behind:
          `<path d="M34 42 Q30 16 48 30 Z" fill="${c1}" ${sw}/>` + // orelha esq
          `<path d="M86 42 Q90 16 72 30 Z" fill="${c1}" ${sw}/>`, // orelha dir
        front:
          `<circle cx="60" cy="74" r="3.2" fill="${stroke}"/>` + // focinho
          `<path d="M60 77 Q56 82 52 80 M60 77 Q64 82 68 80" stroke="${stroke}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
      };
    case "dragon":
      return {
        behind:
          `<path d="M34 40 L24 22 L42 34 Z" fill="${c1}" ${sw}/>` + // chifre esq
          `<path d="M86 40 L96 22 L78 34 Z" fill="${c1}" ${sw}/>` + // chifre dir
          `<path d="M30 70 Q4 58 10 86 Q22 78 34 84 Z" fill="${c1}" ${sw}/>` + // asa esq
          `<path d="M90 70 Q116 58 110 86 Q98 78 86 84 Z" fill="${c1}" ${sw}/>` + // asa dir
          `<path d="M92 96 Q112 98 110 112 Q100 108 94 102 Z" fill="${c1}" ${sw}/>`, // cauda
        front:
          `<path d="M44 96 Q60 108 76 96 Q60 104 44 96 Z" fill="${c0}" opacity=".85"/>` + // barriga
          `<path d="M52 96 L56 100 L60 96 L64 100 L68 96" stroke="${stroke}" stroke-width="1.6" fill="none"/>`, // dentinhos
      };
    case "monster":
      return {
        behind:
          `<path d="M36 38 L30 20 L48 32 Z" fill="${c1}" ${sw}/>` + // chifre esq
          `<path d="M84 38 L90 20 L72 32 Z" fill="${c1}" ${sw}/>`, // chifre dir
        front: `<path d="M48 92 L52 98 L56 92 L60 98 L64 92 L68 98 L72 92" stroke="#fff" stroke-width="2.2" fill="none"/>`, // dentes ziguezague
      };
    case "alien":
      return {
        behind:
          `<line x1="48" y1="30" x2="42" y2="14" stroke="${stroke}" stroke-width="2.5"/>` +
          `<circle cx="41" cy="12" r="4" fill="${c1}" ${sw}/>` + // antena esq
          `<line x1="72" y1="30" x2="78" y2="14" stroke="${stroke}" stroke-width="2.5"/>` +
          `<circle cx="79" cy="12" r="4" fill="${c1}" ${sw}/>`, // antena dir
        front:
          `<circle cx="44" cy="82" r="3" fill="${c1}" opacity=".7"/>` + // manchas
          `<circle cx="74" cy="86" r="2.5" fill="${c1}" opacity=".7"/>` +
          `<circle cx="60" cy="90" r="2" fill="${c1}" opacity=".7"/>`,
      };
    case "robot":
      return {
        behind:
          `<line x1="60" y1="34" x2="60" y2="20" stroke="${stroke}" stroke-width="2.5"/>` +
          `<circle cx="60" cy="17" r="4" fill="${c1}" ${sw}/>`, // antena
        front:
          `<circle cx="36" cy="40" r="2.4" fill="${stroke}"/>` + // parafusos
          `<circle cx="84" cy="40" r="2.4" fill="${stroke}"/>` +
          `<circle cx="36" cy="96" r="2.4" fill="${stroke}"/>` +
          `<circle cx="84" cy="96" r="2.4" fill="${stroke}"/>` +
          `<rect x="50" y="84" width="20" height="8" rx="2" fill="${stroke}" opacity=".25"/>`, // painel
      };
    case "plant":
      return {
        behind:
          `<path d="M60 36 Q60 14 74 12 Q72 28 60 34 Z" fill="#7cc46a" ${sw}/>` + // folha dir
          `<path d="M60 36 Q60 18 48 14 Q50 28 60 34 Z" fill="#8fd676" ${sw}/>`, // folha esq
        front: "",
      };
    case "mushroom":
      return {
        behind: `<path d="M24 56 Q24 22 60 22 Q96 22 96 56 Q60 66 24 56 Z" fill="${c1}" ${sw}/>`, // chapéu
        front:
          `<circle cx="44" cy="44" r="4" fill="#fff" opacity=".85"/>` + // pintas do chapéu
          `<circle cx="72" cy="40" r="5" fill="#fff" opacity=".85"/>` +
          `<circle cx="60" cy="52" r="3" fill="#fff" opacity=".85"/>`,
      };
    case "ghost":
      return {
        behind: "",
        front:
          `<ellipse cx="40" cy="74" rx="5" ry="7" fill="${c0}" opacity=".5"/>` + // bracinhos
          `<ellipse cx="80" cy="74" rx="5" ry="7" fill="${c0}" opacity=".5"/>`,
      };
    case "magical":
      return {
        behind:
          `<path d="M30 64 Q8 60 14 84 Q24 76 34 80 Z" fill="${c1}" opacity=".8" ${sw}/>` + // asinha esq
          `<path d="M90 64 Q112 60 106 84 Q96 76 86 80 Z" fill="${c1}" opacity=".8" ${sw}/>`, // asinha dir
        front:
          `<text x="40" y="44" font-size="11" fill="#fff" opacity=".9">✦</text>` +
          `<text x="74" y="50" font-size="8" fill="#fff" opacity=".8">✦</text>`,
      };
    case "slime":
      return {
        behind: "",
        front: `<ellipse cx="46" cy="56" rx="6" ry="9" fill="#fff" opacity=".35"/>`, // brilho gelatina
      };
    case "cloud":
      return {
        behind: "",
        front: `<path d="M48 92 q3 8 9 4 q3 8 9 2" stroke="#bcd0ff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>`, // chuvinha
      };
    default:
      return { behind: "", front: "" };
  }
}

export interface RenderOptions {
  /** 表情/动作（含扩展表情）；省略时用 idle */
  animation?: PetExpression;
  /** brilho 0..1 (light do SensorySignals) */
  light?: number;
  size?: number;
  /** sobrescreve as cores do corpo: [claro, escuro] (skin equipada da loja) */
  skinColors?: [string, string];
  /** estágio de vida — muda a forma (ovo, olhos de bebê, corpo adulto) */
  stage?: LifeStage;
  /** ramo de evolução — adiciona um detalhe ao adulto (criativo, aventureiro...) */
  branch?: EvolutionBranch;
  /** estilo "rico": sombreamento, brilho/gloss e profundidade extras (mesma arte SVG) */
  rich?: boolean;
  /** 是否绘制角色脚下的椭圆地面阴影（桌宠模式可关掉保持干净） */
  groundShadow?: boolean;
  /** 立体模式：给身体加厚度挤出、底部渐暗与高光（无外部阴影的伪 3D 效果） */
  depth3d?: boolean;
}

/** SVG do OVO (estágio inicial). Casca com manchinhas, sem rosto ainda. */
function eggSVG(
  size: number,
  stroke: string,
  c0: string,
  c1: string,
  light: number,
  name: string,
): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="ovo de ${name}">
  <defs><radialGradient id="egg" cx="50%" cy="38%" r="70%">
    <stop offset="0%" stop-color="${c0}"/><stop offset="100%" stop-color="${c1}"/>
  </radialGradient></defs>
  <ellipse cx="60" cy="112" rx="24" ry="5" fill="#000" opacity="${0.18 * light}"/>
  <path d="M60 18 C86 18 96 54 96 74 C96 98 80 108 60 108 C40 108 24 98 24 74 C24 54 34 18 60 18 Z"
        fill="url(#egg)" stroke="${stroke}" stroke-width="3"/>
  <ellipse cx="50" cy="60" rx="6" ry="9" fill="#fff" opacity="0.25"/>
  <circle cx="70" cy="80" r="4" fill="${stroke}" opacity="0.2"/>
  <circle cx="48" cy="86" r="3" fill="${stroke}" opacity="0.2"/>
</svg>`;
}

/** Detalhe visual por ramo de evolução (aparece em teen/adult/elder). */
function branchDecor(branch: EvolutionBranch | undefined, light: number): string {
  switch (branch) {
    case "creative":
      return `<text x="86" y="34" font-size="16" fill="#ffe08a" opacity="${light}">✦</text>`;
    case "adventurous":
      return `<path d="M44 84 Q60 92 76 84 L74 92 Q60 98 46 92 Z" fill="#ff7a7a" opacity="${0.85 * light}"/>`;
    case "serene":
      return `<path d="M60 14 Q70 6 76 16 Q66 22 60 18 Z" fill="#8fd65c" opacity="${light}"/>`;
    case "social":
      return `<text x="84" y="40" font-size="14" fill="#ff9ec7" opacity="${light}">♥</text>`;
    default:
      return "";
  }
}

/** Estágios que já têm rosto/corpo (egg é tratado à parte). */
function isHatched(stage: LifeStage | undefined): boolean {
  return stage !== undefined && stage !== "egg";
}

/** Raio dos olhos por estágio: bebês têm olhos proporcionalmente maiores. */
function eyeScale(stage: LifeStage | undefined): number {
  switch (stage) {
    case "baby":
      return 1.35;
    case "child":
      return 1.18;
    case "teen":
      return 1.05;
    default:
      return 1;
  }
}

// Categorias "amorfas" — corpo é uma forma única, sem membros (slime, nuvem...).
const BLOB_CATEGORIES = new Set([
  "slime",
  "cloud",
  "ghost",
  "star",
  "pixel-mascot",
  "minimal-mascot",
]);

/** Corpo chibi (tronco + braços + pernas) desenhado abaixo da cabeça grande. */
function chibiBody(c1: string, stroke: string, gid: string): string {
  const sw = `stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"`;
  return (
    // pernas (atrás)
    `<ellipse cx="50" cy="115" rx="7.5" ry="6" fill="${c1}" ${sw}/>` +
    `<ellipse cx="70" cy="115" rx="7.5" ry="6" fill="${c1}" ${sw}/>` +
    // braços
    `<ellipse cx="33" cy="92" rx="6" ry="11" fill="${c1}" ${sw} transform="rotate(14 33 92)"/>` +
    `<ellipse cx="87" cy="92" rx="6" ry="11" fill="${c1}" ${sw} transform="rotate(-14 87 92)"/>` +
    // tronco (gradiente do corpo)
    `<ellipse cx="60" cy="94" rx="20" ry="22" fill="url(#${gid})" ${sw}/>`
  );
}

/** Gera o markup SVG do pet. Determinístico e testável. */
export function renderPetSVG(def: CharacterDef, opts: RenderOptions = {}): string {
  const animation = opts.animation ?? "idle";
  const size = opts.size ?? 150;
  const light = opts.light ?? 1;
  const auto = characterColors(def);
  const [c0, c1] = opts.skinColors ?? [auto[0], auto[1]];
  const stroke = auto[2];

  // Estágio OVO: ainda não nasceu — desenha a casca.
  if (opts.stage === "egg") {
    return eggSVG(size, stroke, c0, c1, light, def.name);
  }

  const limbless = BLOB_CATEGORIES.has(def.category);
  const face = faceFor(animation, "#3a2d12", limbless);
  const features = categoryFeatures(def.category, c0, c1, stroke);
  const gid = `g-${def.id}-${animation}`;
  const op = `${0.6 + 0.4 * light}`;

  // olhos maiores em filhotes; detalhe do ramo de vida em estágios avançados
  const es = eyeScale(opts.stage);
  const eyes =
    es === 1
      ? face.eyes
      : `<g transform="translate(60 58) scale(${es}) translate(-60 -58)">${face.eyes}</g>`;
  const showBranch =
    isHatched(opts.stage) &&
    (opts.stage === "teen" || opts.stage === "adult" || opts.stage === "elder");
  const decor = showBranch ? branchDecor(opts.branch, light) : "";

  const head = `<g opacity="${op}">`;
  const rich = opts.rich === true;
  // Estilo "rico" = visual de ADESIVO/sticker: contorno grosso branco-escuro,
  // gradiente profundo, gloss forte no topo, sombra inferior dentro do corpo e
  // sombra projetada no chão. Bem distinto do vetorial chapado.
  const richDefs = rich
    ? `<radialGradient id="gl-${gid}" cx="36%" cy="24%" r="55%">
         <stop offset="0%" stop-color="#fff" stop-opacity="0.85"/>
         <stop offset="35%" stop-color="#fff" stop-opacity="0.25"/>
         <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
       </radialGradient>
       <radialGradient id="ao-${gid}" cx="50%" cy="92%" r="55%">
         <stop offset="0%" stop-color="#000" stop-opacity="0.35"/>
         <stop offset="60%" stop-color="#000" stop-opacity="0"/>
       </radialGradient>
       <filter id="sh-${gid}" x="-40%" y="-40%" width="180%" height="180%">
         <feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#000" flood-opacity="0.40"/>
       </filter>`
    : "";
  // contorno bem mais grosso no modo rico (cara de sticker)
  const sw = rich ? 5 : 3;
  const depth3d = opts.depth3d === true && !rich;
  const depthDefs = depth3d
    ? `<linearGradient id="dp-${gid}" x1="0" y1="0" x2="0" y2="1">
         <stop offset="0.45" stop-color="#000" stop-opacity="0"/>
         <stop offset="1" stop-color="#000" stop-opacity="0.34"/>
       </linearGradient>
       <radialGradient id="dl-${gid}" cx="28%" cy="22%" r="55%">
         <stop offset="0%" stop-color="#fff" stop-opacity="0.55"/>
         <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
       </radialGradient>`
    : "";
  const svgOpen = `<svg width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="${def.name}, ${def.species}">
  <defs><radialGradient id="${gid}" cx="42%" cy="${rich ? 26 : 40}%" r="${rich ? 78 : 65}%">
    <stop offset="0%" stop-color="${c0}"/><stop offset="${rich ? 70 : 100}%" stop-color="${c1}"/>
    ${rich ? `<stop offset="100%" stop-color="${stroke}"/>` : ""}
  </radialGradient>${richDefs}${depthDefs}</defs>`;

  // gloss (brilho de luz por cima do corpo) só no modo rico
  const bodyFilter = rich ? ` filter="url(#sh-${gid})"` : "";
  // 非 rich 模式也加一小块柔和高光，让身体有一点体积感（不产生外部阴影）
  const softGloss = rich
    ? ""
    : `<ellipse cx="47" cy="54" rx="9" ry="5.5" fill="#fff" opacity="${0.22 * light}" transform="rotate(-25 47 54)"/>`;
  const softHeadGloss = rich
    ? ""
    : `<ellipse cx="48" cy="40" rx="8" ry="5" fill="#fff" opacity="${0.24 * light}" transform="rotate(-25 48 40)"/>`;

  // BLOB: forma única (sem membros) — como os amorfos.
  if (BLOB_CATEGORIES.has(def.category)) {
    const blobPath = bodyPath(def.category);
    const gloss = rich
      ? `<path d="${blobPath}" fill="url(#gl-${gid})"/>`
      : "";
    const ao = rich ? `<path d="${blobPath}" fill="url(#ao-${gid})"/>` : "";
    // 3D 厚度：在主体后方叠两层向下偏移的深色轮廓，形成“有厚度”的边
    const depthBack = depth3d
      ? `<path d="${blobPath}" fill="${stroke}" opacity="0.5" transform="translate(0 4)"/>` +
        `<path d="${blobPath}" fill="${stroke}" opacity="0.32" transform="translate(0 2)"/>`
      : "";
    const depthShade = depth3d
      ? `<path d="${blobPath}" fill="url(#dp-${gid})"/>` +
        `<ellipse cx="45" cy="51" rx="10" ry="6" fill="url(#dl-${gid})" transform="rotate(-25 45 51)"/>` +
        `<ellipse cx="43" cy="46" rx="4" ry="2.4" fill="#fff" opacity="${0.55 * light}" transform="rotate(-28 43 46)"/>`
      : "";
    return `${svgOpen}
  ${opts.groundShadow === false ? "" : `<ellipse cx="60" cy="${rich ? 113 : 112}" rx="${rich ? 30 : 28}" ry="${rich ? 6 : 5}" fill="#000" opacity="${(rich ? 0.28 : 0.18) * light}"/>`}
  <g class="luma-actor">
  ${depthBack}
  ${features.behind}
  <path d="${blobPath}" fill="url(#${gid})" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" opacity="${op}"${bodyFilter}/>
  ${ao}${gloss}${softGloss}${depthShade}
  <circle cx="42" cy="68" r="${rich ? 6 : 5}" fill="#ff9aa2" opacity="${(rich ? 0.7 : 0.55) * light}"/>
  <circle cx="78" cy="68" r="${rich ? 6 : 5}" fill="#ff9aa2" opacity="${(rich ? 0.7 : 0.55) * light}"/>
  ${features.front}
  ${eyes}${face.mouth}${decor}
  </g>
  ${face.extra}
</svg>`;
  }

  // CRIATURA chibi: cabeça grande + tronco + braços + pernas.
  // Cabeça é um círculo (alien um pouco mais oval). As features (orelhas/chifres/
  // antenas) já ficam na região da cabeça; barriga/dentes/manchas no tronco.
  const headShape =
    def.category === "alien"
      ? `<ellipse cx="60" cy="50" rx="36" ry="33" fill="url(#${gid})" stroke="${stroke}" stroke-width="${sw}"${bodyFilter}/>`
      : `<circle cx="60" cy="50" r="34" fill="url(#${gid})" stroke="${stroke}" stroke-width="${sw}"${bodyFilter}/>`;
  const headGloss = rich
    ? def.category === "alien"
      ? `<ellipse cx="60" cy="50" rx="36" ry="33" fill="url(#ao-${gid})"/><ellipse cx="60" cy="50" rx="36" ry="33" fill="url(#gl-${gid})"/>`
      : `<circle cx="60" cy="50" r="34" fill="url(#ao-${gid})"/><circle cx="60" cy="50" r="34" fill="url(#gl-${gid})"/>`
    : "";

  const headDepth = depth3d
    ? def.category === "alien"
      ? `<ellipse cx="60" cy="53" rx="36" ry="33" fill="${stroke}" opacity="0.45"/>`
      : `<circle cx="60" cy="53" r="34" fill="${stroke}" opacity="0.45"/>`
    : "";
  const headShade = depth3d
    ? def.category === "alien"
      ? `<ellipse cx="60" cy="50" rx="36" ry="33" fill="url(#dp-${gid})"/>` +
        `<ellipse cx="60" cy="50" rx="36" ry="33" fill="url(#dl-${gid})"/>`
      : `<circle cx="60" cy="50" r="34" fill="url(#dp-${gid})"/>` +
        `<circle cx="60" cy="50" r="34" fill="url(#dl-${gid})"/>` +
        `<ellipse cx="44" cy="38" rx="4.5" ry="2.6" fill="#fff" opacity="${0.5 * light}" transform="rotate(-28 44 38)"/>`
    : "";
  return `${svgOpen}
  ${opts.groundShadow === false ? "" : `<ellipse cx="60" cy="116" rx="26" ry="5" fill="#000" opacity="${0.18 * light}"/>`}
  <g class="luma-actor">
  ${headDepth}
  ${head}
  ${features.behind}
  ${chibiBody(c1, stroke, gid)}
  ${headShape}
  ${headGloss}${softHeadGloss}${headShade}
  </g>
  ${features.front}
  <circle cx="40" cy="64" r="5" fill="#ff9aa2" opacity="${0.5 * light}"/>
  <circle cx="80" cy="64" r="5" fill="#ff9aa2" opacity="${0.5 * light}"/>
  ${eyes}${face.mouth}${decor}
  </g>
  ${face.extra}
</svg>`;
}

/** Conveniência: deriva animação a partir dos sinais sensoriais. */
export interface FromSignalsOptions {
  size?: number;
  skinColors?: [string, string];
  stage?: LifeStage;
  branch?: EvolutionBranch;
  rich?: boolean;
  /** 临时覆盖表情（用于互动反馈/待机小动作） */
  expression?: PetExpression;
  /** 是否绘制脚下椭圆阴影 */
  groundShadow?: boolean;
  /** 立体模式（厚度挤出 + 底部渐暗 + 高光） */
  depth3d?: boolean;
}

export function renderFromSignals(
  def: CharacterDef,
  signals: SensorySignals,
  opts: FromSignalsOptions | number = {},
): string {
  const o: FromSignalsOptions = typeof opts === "number" ? { size: opts } : opts;
  return renderPetSVG(def, {
    animation: o.expression ?? signals.animation,
    light: signals.light,
    ...(o.size !== undefined ? { size: o.size } : {}),
    ...(o.skinColors !== undefined ? { skinColors: o.skinColors } : {}),
    ...(o.stage !== undefined ? { stage: o.stage } : {}),
    ...(o.branch !== undefined ? { branch: o.branch } : {}),
    ...(o.rich !== undefined ? { rich: o.rich } : {}),
    ...(o.groundShadow !== undefined ? { groundShadow: o.groundShadow } : {}),
    ...(o.depth3d !== undefined ? { depth3d: o.depth3d } : {}),
  });
}
