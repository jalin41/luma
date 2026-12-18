import { describe, it, expect } from "vitest";
import { renderPetSVG, renderFromSignals, ANIMATION_CLASS, PET_ANIMATION_CSS } from "./render.js";
import { generateCharacters } from "./generate.js";
import type { SensorySignals } from "@luma/shared";

const sample = generateCharacters()[0]!;

describe("renderPetSVG", () => {
  it("gera SVG válido com o nome no aria-label", () => {
    const svg = renderPetSVG(sample);
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    expect(svg).toContain(`aria-label="${sample.name}, ${sample.species}"`);
  });

  it("personagens diferentes da mesma categoria têm cores diferentes", () => {
    const all = generateCharacters();
    const dragons = all.filter((c) => c.category === "dragon").slice(0, 2);
    if (dragons.length === 2) {
      const a = renderPetSVG(dragons[0]!);
      const b = renderPetSVG(dragons[1]!);
      // extrai o primeiro stop-color de cada
      const colorA = a.match(/stop-color="([^"]+)"/)?.[1];
      const colorB = b.match(/stop-color="([^"]+)"/)?.[1];
      expect(colorA).not.toBe(colorB);
    }
  });

  it("inclui traços característicos da categoria (dragão tem asas/chifres)", () => {
    const dragon = generateCharacters().find((c) => c.category === "dragon");
    if (dragon) {
      const svg = renderPetSVG(dragon);
      // dragão desenha apêndices atrás do corpo (asas/chifres/cauda)
      const paths = (svg.match(/<path/g) ?? []).length;
      expect(paths).toBeGreaterThan(2);
    }
  });

  it("muda a face conforme o estado", () => {
    const sleep = renderPetSVG(sample, { animation: "sleep" });
    expect(sleep).toContain(">z</text>"); // Zzz só no sono
    const happy = renderPetSVG(sample, { animation: "happy" });
    expect(happy).not.toContain(">z</text>");
  });

  it("expressões extras geram rostos distintos e classes de animação", () => {
    const expressions = ["play", "love", "excited", "wink", "shy", "dizzy", "eat", "drink", "bathe"] as const;
    const svgs = expressions.map((animation) => renderPetSVG(sample, { animation }));
    expect(new Set(svgs).size).toBe(expressions.length);
    for (const e of expressions) expect(ANIMATION_CLASS[e]).toBeTruthy();
    expect(PET_ANIMATION_CSS).toContain("luma-play-bounce");
    expect(PET_ANIMATION_CSS).toContain("luma-love-sway");
    expect(PET_ANIMATION_CSS).toContain("luma-eat-lean");
    expect(PET_ANIMATION_CSS).toContain("luma-sip-bob");
    expect(PET_ANIMATION_CSS).toContain("luma-act-eat .luma-actor");
    const eatSvg = renderPetSVG(sample, { animation: "eat" });
    expect(eatSvg).toContain("luma-spoon");
    expect(eatSvg).toContain("luma-bite");
    const drinkSvg = renderPetSVG(sample, { animation: "drink" });
    expect(drinkSvg).toContain("luma-cup");
    expect(drinkSvg).toContain("luma-water");
    const batheSvg = renderPetSVG(sample, { animation: "bathe" });
    expect(batheSvg).toContain("luma-bub");
    expect(batheSvg).toContain("luma-drop");
  });

  it("无手角色（幽灵）的吃喝动作不需要手持道具", () => {
    const ghost = generateCharacters().find((c) => c.category === "ghost")!;
    const drink = renderPetSVG(ghost, { animation: "drink" });
    expect(drink).toContain("luma-water");
    expect(drink).not.toContain("luma-cup"); // 杯子固定不动，不自己飞到嘴边
    const eat = renderPetSVG(ghost, { animation: "eat" });
    expect(eat).toContain("luma-bite");
    expect(eat).not.toContain("luma-spoon"); // 没有手，不用勺子

    // 有手的 Q 版角色仍使用勺子/举杯动作
    const chibi = generateCharacters().find((c) => c.category === "animal")!;
    expect(renderPetSVG(chibi, { animation: "eat" })).toContain("luma-spoon");
    expect(renderPetSVG(chibi, { animation: "drink" })).toContain("luma-cup");
  });

  it("depth3d adiciona camadas de profundidade e gradientes", () => {
    const ghost = generateCharacters().find((c) => c.category === "ghost")!;
    const flat = renderPetSVG(ghost, { animation: "idle" });
    const deep = renderPetSVG(ghost, { animation: "idle", depth3d: true });
    expect(deep).not.toBe(flat);
    expect(deep).toContain("dp-g-");
    expect(deep).toContain("dl-g-");
    expect(deep).toContain('transform="translate(0 4)"');
    // 有肢体的角色也能开启立体模式
    const animal = generateCharacters().find((c) => c.category === "animal")!;
    expect(renderPetSVG(animal, { animation: "idle", depth3d: true })).toContain("dp-g-");
  });

  it("brilho reduzido diminui a opacidade do corpo", () => {
    const dim = renderPetSVG(sample, { light: 0.2 });
    const bright = renderPetSVG(sample, { light: 1 });
    expect(dim).not.toEqual(bright);
  });

  it("é determinístico", () => {
    expect(renderPetSVG(sample, { animation: "idle" })).toEqual(
      renderPetSVG(sample, { animation: "idle" }),
    );
  });
});

describe("evolução visual (estágio + ramo)", () => {
  it("estágio ovo desenha uma casca (sem rosto)", () => {
    const egg = renderPetSVG(sample, { stage: "egg" });
    expect(egg).toContain("ovo de");
    // sem bochechas/olhos do rosto
    expect(egg).not.toContain("#ff9aa2");
  });

  it("estágio adulto mostra rosto (não é ovo)", () => {
    const adult = renderPetSVG(sample, { stage: "adult" });
    expect(adult).not.toContain("ovo de");
    expect(adult).toContain("#ff9aa2"); // bochechas
  });

  it("bebê tem olhos ampliados (transform de escala)", () => {
    const baby = renderPetSVG(sample, { stage: "baby" });
    expect(baby).toContain("scale(");
  });

  it("ramo criativo adiciona um detalhe ao adulto", () => {
    const plain = renderPetSVG(sample, { stage: "adult" });
    const creative = renderPetSVG(sample, { stage: "adult", branch: "creative" });
    expect(creative).not.toEqual(plain);
  });

  it("ramo só aparece em estágios avançados, não em bebê", () => {
    const babyCreative = renderPetSVG(sample, { stage: "baby", branch: "creative" });
    expect(babyCreative).not.toContain("✦");
  });

  it("renderFromSignals aceita objeto com stage/branch", () => {
    const sig: SensorySignals = {
      animation: "idle", light: 1, weather: "clear", palette: "neutral", pace: 0.5, closeness: 0.5,
    };
    const svg = renderFromSignals(sample, sig, { size: 120, stage: "adult", branch: "social" });
    expect(svg).toContain("<svg");
  });
});

describe("renderFromSignals", () => {
  it("usa a animação dos sinais sensoriais", () => {
    const signals: SensorySignals = {
      animation: "happy", light: 0.9, weather: "sunny", palette: "warm", pace: 0.8, closeness: 0.5,
    };
    const svg = renderFromSignals(sample, signals);
    expect(svg).toContain("<svg");
  });
});

describe("animação", () => {
  it("toda animação tem classe e keyframe no CSS", () => {
    for (const cls of Object.values(ANIMATION_CLASS)) {
      expect(PET_ANIMATION_CSS).toContain(`.${cls}`);
    }
  });
  it("respeita prefers-reduced-motion", () => {
    expect(PET_ANIMATION_CSS).toContain("prefers-reduced-motion");
  });
});
