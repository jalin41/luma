import React from "react";
import ReactDOM from "react-dom/client";
import { hydrateFromSqlite } from "./repositories";
import { STORAGE_KEYS } from "./lib/dataPrivacy";
import "./index.css";

async function boot() {
  // Restaura o cache local a partir do SQLite (durável) ANTES de importar o App:
  // os stores Zustand leem o localStorage no momento em que seus módulos são
  // avaliados, então a importação dinâmica garante que já vejam os dados restaurados.
  await hydrateFromSqlite(STORAGE_KEYS).catch(() => false);
  const { default: App } = await import("./App");
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void boot();
