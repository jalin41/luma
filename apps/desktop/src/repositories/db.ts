// Acesso ao SQLite via tauri-plugin-sql. O pacote JS é empacotado junto com o
// frontend (é apenas um wrapper fino de invoke), e só é inicializado quando o
// app roda dentro do Tauri; no browser/dev db() retorna null e os repositórios
// usam memória. Veja docs/03-BANCO-DE-DADOS.md.
import Database from "@tauri-apps/plugin-sql";

export interface SqlDatabase {
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
}

let dbPromise: Promise<SqlDatabase | null> | null = null;

/** True quando rodando dentro do Tauri (tem acesso ao SQLite nativo). */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function db(): Promise<SqlDatabase | null> {
  if (dbPromise) return dbPromise;
  if (!isTauri()) {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = Database.load("sqlite:luma.db")
    .then((database) => database as unknown as SqlDatabase)
    .catch((e) => {
      console.warn("SQLite 初始化失败，将仅使用 localStorage", e);
      dbPromise = null;
      return null;
    });
  return dbPromise;
}
