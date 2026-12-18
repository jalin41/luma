// PetView — renderiza o pet animado a partir do estado sensorial.
// Reusa o renderizador puro de @luma/characters (mesma fonte que a Web).
import { useEffect } from "react";
import {
  renderFromSignals,
  ANIMATION_CLASS,
  PET_ANIMATION_CSS,
  type PetExpression,
} from "@luma/characters";
import { pluginRegistry } from "@luma/core";
import { useArtStore } from "../stores/artStore";
import type {
  CharacterDef,
  SensorySignals,
  LifeStage,
  EvolutionBranch,
} from "@luma/shared";

let cssInjected = false;
function usePetAnimationCSS() {
  useEffect(() => {
    if (cssInjected) return;
    const style = document.createElement("style");
    style.textContent = PET_ANIMATION_CSS;
    document.head.appendChild(style);
    cssInjected = true;
  }, []);
}

interface PetViewProps {
  character: CharacterDef;
  signals: SensorySignals;
  size?: number;
  /** multiplicador de tamanho por estágio de vida (crescimento é sentido) */
  scale?: number;
  /** cores [claro, escuro] da skin equipada (loja); null = padrão do personagem */
  skinColors?: [string, string] | null;
  /** estágio de vida — muda a forma do pet (ovo, bebê, adulto...) */
  stage?: LifeStage;
  /** ramo de evolução — adiciona um detalhe ao adulto */
  branch?: EvolutionBranch;
  /** 临时表情/动作覆盖（贴贴、玩耍、卖萌、待机小动作等） */
  expression?: PetExpression;
  /** 是否绘制角色脚下椭圆阴影（桌宠模式传 false） */
  groundShadow?: boolean;
  /** 立体模式（伪 3D 厚度与光影） */
  depth3d?: boolean;
  onPet?: () => void;
}

export function PetView({ character, signals, size = 200, scale = 1, skinColors, stage, branch, expression, groundShadow, depth3d, onPet }: PetViewProps) {
  usePetAnimationCSS();
  const artStyle = useArtStore((s) => s.style);
  const effectiveExpression = expression ?? signals.animation;
  const animClass = ANIMATION_CLASS[effectiveExpression];
  const px = Math.round(size * scale);

  // Arte híbrida: no estilo "ai", se um sprite-pack fornecer arte para este pet
  // (e já nasceu), usa o sprite; caso contrário (ou estilo "vector"), cai no
  // renderizador vetorial — que sempre funciona. Alterna com um clique nos Ajustes.
  const sprite =
    artStyle === "ai" && stage !== "egg"
      ? pluginRegistry.spriteFrame(character.id, effectiveExpression)
      : undefined;

  const inner = sprite ? (
    <img
      src={sprite}
      width={px}
      height={px}
      alt={character.name}
      draggable={false}
      style={{ filter: `brightness(${0.7 + signals.light * 0.5})` }}
    />
  ) : (
    <div
      style={{ filter: `brightness(${0.7 + signals.light * 0.5})` }}
      dangerouslySetInnerHTML={{
        __html: renderFromSignals(character, signals, {
          size: px,
          expression: effectiveExpression,
          // estilo "ai" sem sprite -> render rico (sombra+brilho); senão vetorial
          rich: artStyle === "ai",
          ...(groundShadow !== undefined ? { groundShadow } : {}),
          ...(depth3d !== undefined ? { depth3d } : {}),
          ...(skinColors ? { skinColors } : {}),
          ...(stage ? { stage } : {}),
          ...(branch ? { branch } : {}),
        }),
      }}
    />
  );

  return (
    <button
      type="button"
      onClick={onPet}
      aria-label={`摸摸 ${character.name}`}
      className="bg-transparent border-0 cursor-pointer p-0"
      style={{ transform: `translateY(${(1 - signals.closeness) * 8}px)` }}
    >
      <div className={animClass}>{inner}</div>
    </button>
  );
}
