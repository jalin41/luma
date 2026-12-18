// Barra de título custom (janela Tauri sem bordas). Arrastável + botões.
// Usa a API GLOBAL do Tauri (window.__TAURI__), exposta por withGlobalTauri:true —
// mais robusta que import dinâmico (que o Vite externaliza e o webview não resolve).
import { isTauri } from "../repositories";

interface TauriWin {
  minimize(): Promise<void>;
  hide(): Promise<void>;
  close(): Promise<void>;
  toggleMaximize(): Promise<void>;
}

function getWin(): TauriWin | null {
  const g = window as unknown as {
    __TAURI__?: { window?: { getCurrentWindow?: () => TauriWin } };
  };
  return g.__TAURI__?.window?.getCurrentWindow?.() ?? null;
}

export function TitleBar({
  title,
  onPetMode,
}: {
  title: string;
  onPetMode?: () => void;
}) {
  const tauri = isTauri();

  const act = (fn: (w: TauriWin) => Promise<void>) => () => {
    const w = getWin();
    if (w) void fn(w);
  };

  return (
    <div
      data-tauri-drag-region
      className="luma-titlebar flex shrink-0 items-center justify-between px-3 py-2"
    >
      <div className="flex items-center gap-2" data-tauri-drag-region>
        <span className="text-base">🌙</span>
        <span className="text-xs font-semibold tracking-wide text-luma-muted">
          {title}
        </span>
      </div>
      {tauri && (
        <div className="flex items-center gap-1">
          {onPetMode && (
            <button
              type="button"
              onClick={onPetMode}
              className="grid h-7 w-7 place-items-center rounded-lg text-sm text-luma-muted transition hover:bg-white/60 hover:text-luma-ink"
              aria-label="桌宠模式"
              title="桌宠模式（只把宠物放到桌面上）"
            >
              🐾
            </button>
          )}
          <button
            type="button"
            onClick={act((w) => w.minimize())}
            className="grid h-7 w-7 place-items-center rounded-lg text-luma-muted transition hover:bg-white/60"
            aria-label="最小化"
            title="最小化"
          >
            –
          </button>
          <button
            type="button"
            onClick={act((w) => w.toggleMaximize())}
            className="grid h-7 w-7 place-items-center rounded-lg text-luma-muted transition hover:bg-white/60"
            aria-label="最大化"
            title="最大化 / 还原"
          >
            ▢
          </button>
          <button
            type="button"
            onClick={act((w) => w.hide())}
            className="grid h-7 w-7 place-items-center rounded-lg text-luma-muted transition hover:bg-red-500/10 hover:text-red-600"
            aria-label="隐藏到托盘"
            title="隐藏到托盘"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
