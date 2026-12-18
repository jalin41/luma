// 开机自启开关（Windows 注册表 HKCU\...\Run，由 Rust 命令实现）。
type CoreBridge = {
  __TAURI__?: {
    core?: {
      invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
  };
};

function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> | null {
  const fn = (window as unknown as CoreBridge).__TAURI__?.core?.invoke;
  if (!fn) return null;
  return fn(cmd, args) as Promise<T>;
}

export async function isAutostartEnabled(): Promise<boolean> {
  const p = invoke<boolean>("get_autostart");
  if (!p) return false;
  try {
    return Boolean(await p);
  } catch {
    return false;
  }
}

export async function setAutostartEnabled(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
  const p = invoke<boolean>("set_autostart", { enabled });
  if (!p) return { ok: false, error: "仅桌面应用支持开机自启" };
  try {
    await p;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
