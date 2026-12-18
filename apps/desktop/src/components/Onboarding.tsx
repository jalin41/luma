// Onboarding — o "primeiro encontro": escolher CATEGORIA → personagem e dar nome.
// Expõe todos os 100+ personagens do catálogo. Momento mágico, sem números.
import { useMemo, useState } from "react";
import type { CharacterCategory } from "@luma/shared";
import { catalog } from "../stores/petStore";
import { useAppStore } from "../stores/appStore";
import { useProgressStore } from "../stores/progressStore";
import { PetView } from "./PetView";
import { TitleBar } from "./TitleBar";
import { CATEGORY_LABEL, RARITY_STYLE, SPECIES_LABEL, ARCHETYPE_LABEL, RARITY_LABEL } from "../lib/categories";
import { toSensorySignals, DEFAULT_STATE } from "@luma/core";

const idleSignals = toSensorySignals(DEFAULT_STATE);

export function Onboarding() {
  const adopt = useAppStore((s) => s.adopt);
  const award = useProgressStore((s) => s.award);

  // categorias presentes no catálogo, na ordem do mapa de rótulos
  const categories = useMemo(() => {
    const present = new Set(catalog.map((c) => c.category));
    return (Object.keys(CATEGORY_LABEL) as CharacterCategory[]).filter((c) =>
      present.has(c),
    );
  }, []);

  const [category, setCategory] = useState<CharacterCategory>(categories[0]!);
  const inCategory = useMemo(
    () => catalog.filter((c) => c.category === category),
    [category],
  );

  const [selectedId, setSelectedId] = useState(inCategory[0]?.id ?? catalog[0]!.id);
  const [name, setName] = useState("");

  const selected =
    catalog.find((c) => c.id === selectedId) ?? inCategory[0] ?? catalog[0]!;

  const pickCategory = (c: CharacterCategory) => {
    setCategory(c);
    const first = catalog.find((x) => x.category === c);
    if (first) setSelectedId(first.id);
  };

  const handleAdopt = () => {
    adopt(selected.id, name);
    award("first_meeting"); // 🥚 primeiro encontro
  };

  return (
    <div className="luma-app-shell flex h-full w-full flex-col overflow-hidden text-luma-ink">
      <TitleBar title="LUMA" />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 pb-4">
        <header className="text-center fade-up">
          <h1 className="bg-gradient-to-r from-luma-accent to-luma-accent2 bg-clip-text text-xl font-extrabold text-transparent">
            找到你的伙伴
          </h1>
          <p className="mt-0.5 text-xs text-luma-muted">
            {catalog.length} 只小生物在等你 —— 选一个类型认识它
          </p>
        </header>

        {/* palco do escolhido */}
        <div
          key={selected.id}
          className="glass-card pop relative flex flex-col items-center gap-1 overflow-hidden rounded-[24px] py-4"
        >
          <div className="aura opacity-70" />
          <PetView character={selected} signals={idleSignals} size={120} />
          <p className="text-base font-bold">{selected.name}</p>
          <p className="max-w-[16rem] text-center text-[11px] text-luma-muted">
            {SPECIES_LABEL[selected.species] ?? selected.species.replace(/-/g, " ")} · {ARCHETYPE_LABEL[selected.archetype] ?? selected.archetype}
          </p>
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide ${RARITY_STYLE[selected.rarity] ?? ""}`}
          >
            {RARITY_LABEL[selected.rarity] ?? selected.rarity}
          </span>
        </div>

        {/* seletor de categoria */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => pickCategory(c)}
              className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition ${
                category === c
                  ? "liquid-tab-active"
                  : "glass-chip text-luma-muted hover:text-luma-ink"
              }`}
            >
              <span aria-hidden>{CATEGORY_LABEL[c].emoji}</span>
              {CATEGORY_LABEL[c].label}
            </button>
          ))}
        </div>

        {/* personagens da categoria */}
        <div className="grid grid-cols-5 gap-2">
          {inCategory.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              aria-pressed={c.id === selectedId}
              title={c.name}
              className={`flex flex-col items-center rounded-2xl p-1 transition ${
                c.id === selectedId
                  ? "liquid-selected scale-105"
                  : "glass-chip hover:brightness-110"
              }`}
            >
              <PetView character={c} signals={idleSignals} size={40} />
              <span className="mt-0.5 max-w-full truncate text-[9px] text-luma-muted">
                {c.name}
              </span>
            </button>
          ))}
        </div>

        {/* nome + adotar */}
        <div className="flex flex-col gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`给 ${selected.name} 起个名字吧？`}
            maxLength={20}
            className="glass-input rounded-2xl px-4 py-2.5 text-sm text-luma-ink outline-none"
          />
          <button
            type="button"
            onClick={handleAdopt}
            className="glass-btn-primary rounded-2xl px-4 py-2.5 text-sm font-bold transition active:scale-[0.99]"
          >
            领养 {name.trim() || selected.name} 💗
          </button>
        </div>
      </div>
    </div>
  );
}
