// 应用内确认弹窗 — 替代 WebView 自带的 window.confirm（在 Tauri 里原生弹窗样式突兀且可能显示不全）。
import { useEffect } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "确定",
  cancelLabel = "取消",
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      if (e.key === "Enter") onConfirm();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel, onConfirm]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#6650a0]/20 p-5 backdrop-blur-[6px] fade-up"
      onClick={onCancel}
      role="presentation"
    >
      <div
        className="glass-strong pop w-full max-w-[330px] rounded-[24px] p-4 text-luma-ink"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h3 className="mb-1.5 text-sm font-bold">{title}</h3>
        <p className="mb-4 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-luma-muted">
          {message}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="glass-btn flex-1 rounded-xl px-3 py-2 text-xs text-luma-ink"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
              danger ? "glass-danger" : "glass-btn-primary"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
