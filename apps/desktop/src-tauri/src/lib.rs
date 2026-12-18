// LUMA Desktop — lógica de inicialização (Tauri v2).
// Janela transparente, sempre-no-topo (desktop pet). Persistência: SQLite local.
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::{Effect, EffectsBuilder},
    Emitter, Manager,
};
use tauri_plugin_sql::{Builder as SqlBuilder, Migration, MigrationKind};

/// 托盘图标：左键显示窗口；右键菜单：打开完整面板 / 隐藏窗口 / 退出
fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "打开完整面板", true, None::<&str>)?;
    let hide_item = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 LUMA", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_item, &hide_item, &quit_item])?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("LUMA")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
                let _ = app.emit("luma://panel", ());
            }
            "hide" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
                // 左键也切回完整面板模式（桌宠模式下点托盘不会只显示小窗口）
                let _ = app.emit("luma://panel", ());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}

/// 液态玻璃窗口效果：完整面板模式启用系统 Acrylic 模糊 + 圆角阴影；
/// 桌宠模式清除效果，保持窗口完全透明（不遮挡也不影响背后窗口）。
#[tauri::command]
fn set_window_glass(window: tauri::WebviewWindow, enabled: bool) -> Result<(), String> {
    if enabled {
        let _ = window.set_shadow(true);
        window
            .set_effects(EffectsBuilder::new().effect(Effect::Acrylic).build())
            .map_err(|e| format!("无法启用窗口玻璃效果：{e}"))
    } else {
        let none: Option<tauri::utils::config::WindowEffectsConfig> = None;
        let _ = window.set_effects(none);
        let _ = window.set_shadow(false);
        Ok(())
    }
}

/// 开机自启（Windows：HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run 下的 LUMA 值）
#[tauri::command]
fn get_autostart() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let out = std::process::Command::new("reg")
            .args([
                "query",
                "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
                "/v",
                "LUMA",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("无法检查开机自启：{e}"))?;
        Ok(out.status.success())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(false)
    }
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
        if enabled {
            let exe = std::env::current_exe().map_err(|e| format!("无法获取程序路径：{e}"))?;
            let exe_str = exe.to_string_lossy().to_string();
            let out = std::process::Command::new("reg")
                .args([
                    "add",
                    key,
                    "/v",
                    "LUMA",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &format!("\"{exe_str}\""),
                    "/f",
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map_err(|e| format!("无法设置开机自启：{e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(true)
        } else {
            let _ = std::process::Command::new("reg")
                .args(["delete", key, "/v", "LUMA", "/f"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            Ok(false)
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = enabled;
        Err("当前系统暂不支持开机自启".into())
    }
}

fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "schema inicial do LUMA",
            sql: include_str!("../../../../packages/db/sqlite/schema.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "tabela key-value para estado do app (durabilidade)",
            sql: "CREATE TABLE IF NOT EXISTS app_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);",
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            SqlBuilder::default()
                .add_migrations("sqlite:luma.db", migrations())
                .build(),
        )
        .setup(|app| {
            build_tray(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_autostart,
            set_autostart,
            set_window_glass
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o LUMA");
}
