# LUMA — Status Atual (snapshot)

Resumo do que está **construído e testado** vs. o que vem a seguir.

## ✅ Pronto e testado (262 testes, type-check limpo)

### Domínio puro (`packages/core`)
- **Tamagotchi Engine** — estados vitais, decay/regen, sinais sensoriais (sem barras).
- **Safety Layer** — inspeção de entrada/saída, regras inquebráveis, oferta de recursos.
- **AI Engine** — `AIProvider` + `MockProvider` + `LocalOllamaProvider` (local) +
  `OpenAICompatProvider` (gateway OpenAI-compatible, com streaming SSE e timeout
  por inatividade) + prompt builder.
- **Memory Engine** — extração (regras + LLM), ranking, busca por tópico, resumos
  rolantes e camadas de memória.
- **Relationship Engine** — amizade/confiança/familiaridade + estágios.
- **Growth Engine** — ciclo de vida (egg→baby→child→teen→adult→elder), care-quality,
  ramo de evolução por estilo de vida; nunca pune ausência.
- **Achievement Engine** — badges + streak com proteção gentil (streak freeze).
- **Activity / Economy / World / Narrative / Events / Support / Sync** — engines puras
  para mini-games, loja, mundo espelho, narrativa, eventos, ajuda e sincronização.

### Dados (`packages/characters`)
- 100 personagens gerados (14 categorias, inclui monstros/dragões/cães corajosos).
- Renderizador SVG kawaii animado (5 estados + expressões de interação) reutilizável
  Desktop/Web; 3D em Three.js para a categoria fantasma (com fallback 2D).

### App Desktop (`apps/desktop`) — Tauri + React + Zustand + Tailwind
- Onboarding (adoção + nome) + ritual de eclosão do ovo; interface em chinês.
- Casa: pet animado (2D vetorial ou 3D para fantasmas), cena reativa, barra de interações.
- **Modo 桌宠 (desktop pet)**: janela transparente pequena, sempre no topo, arrastável,
  clique atravessa áreas transparentes, ações rápidas, menu de contexto, balão com
  streaming de resposta, pedidos gentis de cuidado (fome/limpeza).
- **Bandeja do sistema**: abrir painel completo / ocultar / sair; botão fechar oculta
  para a bandeja.
- **Início automático no Windows** (opcional, via registro HKCU).
- Conversar: Safety + Memory + Relationship + resumo rolante; 3 modos de IA:
  简易 offline (Mock), Ollama local e gateway OpenAI-compatible (opt-in).
- Necessidades gentis (fome/limpeza) com decay por tempo real e lembretes suaves.
- Conquistas, crescimento, hábitos, diário, mundo espelho, respiração, pescaria, loja,
  apoio (recursos por país + contatos), configurações e privacidade.
- Persistência: `localStorage` + espelho SQLite (`app_kv`, `character_states`) via
  `@tauri-apps/plugin-sql`, com hidratação antes de inicializar os stores.
- Exportar backup / importar backup (básico) e "limpar todos os dados" (remove
  localStorage, `app_kv`, `character_states`).

### Web / API
- `apps/web`: site institucional Next.js (páginas em português).
- `apps/api`: API de sync opcional (em memória) com push/pull, CORS restrito a origens
  locais/Tauri, limite de corpo e token opcional (`LUMA_SYNC_TOKEN`); o desktop aplica
  os registros recebidos no pull.

## ⚠️ Limitações conhecidas
- Backup/importação ainda é básico (não cobre configurações nem valida schema).
- Sync não persiste no servidor (em memória) e não há tombstones para deleções locais.
- Interface do desktop em chinês; README/documentos em português (i18n pendente).
- Bundle do desktop inclui Three.js (~950 KB) por importar o Ghost3D estaticamente.

## 🔜 Próximo (ver docs/12)
- **TTS** e "sonhos" do pet; galeria comunitária.
- **Persistência total em SQLite** (migrar stores de localStorage para tabelas).
- **Sync bidirecional completo**: outbox persistente/tombstones, PostgreSQL no servidor.
- **Web sincronizada** consumindo o pull em tempo (quase) real.
- **i18n** (pt-BR / zh-CN) e ampliação de testes do app desktop.

## Como rodar
- **Web (preview rápido):** `pnpm --filter @luma/desktop dev` → http://localhost:1420
- **App de PC (nativo):** `pnpm --filter @luma/desktop tauri dev`
  (requer Rust — já instalado neste ambiente). 1ª compilação demora (compila ~600 crates).
- **Testes:** `pnpm -r test` · **Type-check:** `pnpm -r typecheck`
- **Gerar personagens:** `pnpm --filter @luma/characters generate`
- **Galeria visual:** `pnpm --filter @luma/characters gallery`
