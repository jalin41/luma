// Privacidade — exportar / importar / apagar TODOS os dados do usuário.
// Requisito do produto (docs/01 e briefing): dados são do usuário, sempre
// exportáveis e apagáveis. Hoje os stores usam localStorage (+ espelho SQLite);
// este módulo é a fonte única das chaves para um backup/restauro coerente.
import { db, kvGet, kvSet, flushKvWrites } from "../repositories";

/**
 * Chaves incluídas no backup do usuário (dados de conteúdo).
 * Configurações/credenciais (luma.ai, luma.sync, luma.windowMode, luma.art)
 * ficam fora do backup de propósito para não vazar API Key.
 */
export const LUMA_KEYS = [
  "luma.adoption", // appStore — pet adotado + nome
  "luma.progress", // progressStore — crescimento, badges, streak
  "luma.habits", // habitsStore — hábitos + fagulhas
  "luma.shop", // shopStore — itens cosméticos
  "luma.memories", // memoryStore — diário + memórias
  "luma.support", // supportStore — contatos + emergência
  "luma.chat.v1", // chatStore — 聊天记录 + 关系值
  "luma.summaries.v1", // memoryStore — 对话滚动摘要
  "luma.needs.v1", // needsStore — 饱食度/清洁度
] as const;

/**
 * Todas as chaves persistidas pelo app (inclui configurações e credenciais),
 * usadas para hidratar do SQLite no boot e para "清除所有数据".
 */
export const STORAGE_KEYS = [
  ...LUMA_KEYS,
  "luma.ai", // aiStore — provider/modelo + API Key (local)
  "luma.sync", // syncStore — modo + servidor + token
  "luma.windowMode", // windowStore — painel/桌宠
  "luma.art", // artStore — estilo de arte (string crua)
] as const;

export interface LumaBackup {
  app: "LUMA";
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
}

/** Coleta todos os dados num objeto serializável. */
export function exportData(): LumaBackup {
  const data: Record<string, unknown> = {};
  for (const key of LUMA_KEYS) {
    const raw = kvGet(key);
    if (raw !== null) {
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  }
  return {
    app: "LUMA",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

/** Dispara o download de um arquivo .json com o backup. */
export function downloadBackup(): void {
  const backup = exportData();
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `luma-backup-${backup.exportedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Restaura um backup (substitui os dados atuais). Retorna true se válido. */
export function importBackup(json: string): boolean {
  let parsed: LumaBackup;
  try {
    parsed = JSON.parse(json) as LumaBackup;
  } catch {
    return false;
  }
  if (parsed?.app !== "LUMA" || typeof parsed.data !== "object") return false;
  for (const key of LUMA_KEYS) {
    if (key in parsed.data) {
      kvSet(key, JSON.stringify(parsed.data[key]));
    }
  }
  return true;
}

/**
 * Apaga TODOS os dados do LUMA (irreversível): localStorage, espelho SQLite
 * (app_kv) e tabelas de estado (character_states). Aguarda as escritas
 * pendentes antes de deletar para evitar que um write antigo recrie registros.
 */
export async function eraseAllData(): Promise<void> {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("luma.") || (STORAGE_KEYS as readonly string[]).includes(key))) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    /* ignore */
  }
  for (const key of STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  // Garante que nenhum write anterior em andamento seja aplicado depois do DELETE.
  await flushKvWrites();
  const database = await db();
  if (!database) return;
  try {
    await database.execute("DELETE FROM app_kv");
  } catch {
    /* ignore */
  }
  try {
    await database.execute("DELETE FROM character_states");
  } catch {
    /* ignore */
  }
}
