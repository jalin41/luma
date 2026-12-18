# LUMA — Sync Engine

Sincronização **opcional** (opt-in) entre Desktop e Web/nuvem. Padrão: `local`
(nada sai da máquina). Veja docs/01-ARQUITETURA.md (ADR-005) e 03-BANCO-DE-DADOS.

> Status: lógica pura (`packages/core/src/sync`), API HTTP (`apps/api`, em memória)
> e cliente no desktop (`apps/desktop/src/lib/syncClient.ts` + `stores/syncStore.ts`)
> implementados. O pull já é aplicado em `memoryStore` e `habitsStore` no desktop.

## Modos (`SyncMode`)
- **local** — 100% offline, sem servidor (padrão).
- **cloud** — espelha tudo na nuvem.
- **hybrid** — local é a verdade; nuvem é backup/espelho.

## Política de conflito: last-write-wins por entidade
Cada registro sincronizável (`Syncable`) tem `id`, `updatedAt` (ISO UTC) e
`syncVersion` (inteiro monotônico). Ao mesclar, vence:
1. maior `syncVersion`; em empate,
2. `updatedAt` mais recente.

Remoção é soft delete (`deletedAt`) — sincroniza como uma escrita normal.

## Funções puras (`core/sync`)
- `remoteWins(local, remote)` — decisão de conflito.
- `mergeRecords(localById, remote[])` — aplica o lote remoto (LWW) e diz o que mudou.
- `nextCursor(records, current)` — nova marca d'água (maior `syncVersion`).
- `makeOutboxEntry(entity, payload)` — cria item da fila de saída.
- `compactOutbox(entries)` — mantém só a última op por (entity,id).
- `ackOutbox(entries, acked)` — limpa a fila após confirmação do servidor.

## Fluxo no desktop
```
PUSH:  collectLocal() → POST /sync/push
PULL:  GET /sync/pull?entity=&since=cursor → mergeRemote() nos stores → cursor atualizado
```
Entidades atuais: `memories` e `habit_logs`. O servidor atribui `syncVersion`
monotônica por entidade e mantém registros deletados (`deletedAt`) para propagar
a remoção no pull.

## API (`apps/api`)
Rotas: `GET /health`, `POST /sync/push`, `GET /sync/pull?entity=&since=`.
Store padrão em memória (troca por PostgreSQL no futuro).

### Configuração por variáveis de ambiente
- `PORT` (padrão `4000`) e `HOST` (padrão `127.0.0.1` — só loopback).
- `LUMA_SYNC_TOKEN` — se definido, exige `Authorization: Bearer <token>` nas rotas
  `/sync/*` (no desktop, preencher o campo "访问令牌" nas Configurações).
- `ALLOWED_ORIGINS` — lista separada por vírgulas; padrão inclui localhost:3000,
  localhost:1420 e origens Tauri (`tauri://localhost`, `http(s)://tauri.localhost`).
- `MAX_BODY_BYTES` — limite do corpo JSON (padrão 2 MB → HTTP 413).

Se `HOST` for exposto na rede, use `LUMA_SYNC_TOKEN` e restrinja `ALLOWED_ORIGINS`.

## Privacidade
- Em `local`, o Sync Engine nunca é acionado.
- O usuário escolhe o modo; pode exportar/apagar a qualquer momento (aba Ajustes).
- Conversas/diário só sincronizam se o modo permitir — nunca por padrão.

## Próximo
1. Persistir o store do servidor (PostgreSQL) e tombstones para deleções locais.
2. Outbox durável no desktop (SQLite) com ack por versão.
3. `apps/web` consumindo o pull para refletir o pet em tempo (quase) real.
