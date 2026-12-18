// Configurações — país (Help Hub), provider de IA (futuro) e PRIVACIDADE:
// exportar / importar / apagar todos os dados. Tudo local, do usuário.
import { useEffect, useRef, useState } from "react";
import { stageLabel, describeModels, pickBestModel } from "@luma/core";
import { useSupportStore } from "../stores/supportStore";
import { useProgressStore } from "../stores/progressStore";
import { useAiStore } from "../stores/aiStore";
import { useSyncStore } from "../stores/syncStore";
import { useArtStore } from "../stores/artStore";
import { useMemoryStore } from "../stores/memoryStore";
import { useChatStore } from "../stores/chatStore";
import { isAutostartEnabled, setAutostartEnabled } from "../lib/autostart";
import { ConfirmDialog } from "./ConfirmDialog";
import type { SyncMode } from "@luma/shared";
import { downloadBackup, importBackup, eraseAllData } from "../lib/dataPrivacy";

const COUNTRIES = [
  { code: "CN", label: "🇨🇳 中国" },
  { code: "INT", label: "🌍 国际" },
];

export function SettingsPanel() {
  const country = useSupportStore((s) => s.country);
  const setCountry = useSupportStore((s) => s.setCountry);
  const growth = useProgressStore((s) => s.growth);
  const demoGrow = useProgressStore((s) => s.demoGrow);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"clearChat" | "erase" | null>(null);

  const onImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importBackup(String(reader.result));
      setMsg(ok ? "数据已恢复！正在重新打开……" : "文件无效。");
      if (ok) setTimeout(() => location.reload(), 900);
    };
    reader.readAsText(file);
  };

  const onClearChat = () => setDialog("clearChat");
  const onErase = () => setDialog("erase");

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      {/* país */}
      <section>
        <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
          国家/地区（求助资源）
        </h3>
        <div className="flex gap-2">
          {COUNTRIES.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => setCountry(c.code)}
              className={`flex-1 rounded-xl border px-3 py-2 text-sm transition ${
                country === c.code
                  ? "border-luma-accent bg-luma-accent/15 text-luma-ink"
                  : "border-white/10 bg-white/[0.05] text-luma-muted hover:bg-white/[0.1]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </section>

      {/* demonstração de crescimento */}
      <section>
        <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
          成长（演示）
        </h3>
        <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3">
          <p className="mb-2 text-[12px] text-luma-muted">
            当前阶段：{" "}
            <b className="text-luma-ink">{stageLabel(growth.stage)}</b>。点下面的按钮可以让宠物立即进化（正常使用时会随着时间与照顾慢慢成长）。
          </p>
          <button
            type="button"
            onClick={() => demoGrow()}
            className="w-full rounded-xl bg-gradient-to-r from-luma-accent to-luma-accent2 px-3 py-2 text-sm font-bold text-luma-bg0 transition hover:brightness-110"
          >
            ✨ 立即成长
          </button>
        </div>
      </section>

      {/* Estilo de arte */}
      <ArtSection />

      {/* IA */}
      <AiSection />

      {/* 长期记忆管理 */}
      <MemorySection />

      {/* Sincronização */}
      <SyncSection />

      {/* 开机自启 */}
      <StartupSection />

      {/* privacidade */}
      <section>
        <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
          你的数据
        </h3>
        <p className="mb-2 px-1 text-[11px] leading-relaxed text-luma-muted">
          所有数据都保存在你的电脑上。你可以随时导出或删除它们。
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              downloadBackup();
              setMsg("备份已导出 💾");
            }}
            className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-luma-ink transition hover:bg-white/[0.1]"
          >
            💾 导出我的数据
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-luma-ink transition hover:bg-white/[0.1]"
          >
            📂 导入备份
          </button>
          <button
            type="button"
            onClick={onClearChat}
            className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-luma-ink transition hover:bg-white/[0.1]"
          >
            🧹 清空聊天记录
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
            }}
          />
          <button
            type="button"
            onClick={onErase}
            className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200 transition hover:bg-red-500/20"
          >
            🔄 从零开始（清除所有数据）
          </button>
        </div>
        {msg && (
          <p className="mt-2 rounded-xl border border-luma-accent/20 bg-luma-accent/10 p-2 text-[12px] text-luma-ink fade-up">
            {msg}
          </p>
        )}
      </section>

      <p className="px-1 pb-2 text-center text-[10px] text-luma-muted/70">
        LUMA 是陪伴与关怀 —— 不能替代专业帮助。💛
      </p>

      <ConfirmDialog
        open={dialog === "clearChat"}
        title="清空聊天记录"
        message={"确定清空全部聊天记录吗？\n\n宠物、关系、长期记忆和日记不受影响，但模型会忘记最近聊过的上下文。"}
        confirmLabel="清空记录"
        danger
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          useChatStore.getState().clearHistory();
          setMsg("聊天记录已清空 🧹");
        }}
      />
      <ConfirmDialog
        open={dialog === "erase"}
        title="从零开始"
        message={"这会清除所有数据（宠物、日记、习惯、成就、联系人）并回到最初——就像一只全新的 LUMA。\n\n无法撤销。"}
        confirmLabel="清除所有数据"
        danger
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          setMsg("正在清除所有数据……");
          void eraseAllData().finally(() => location.reload());
        }}
      />
    </div>
  );
}

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  unknown: { text: "—", cls: "text-luma-muted" },
  checking: { text: "检测中……", cls: "text-amber-200" },
  online: { text: "● 已连接", cls: "text-emerald-300" },
  offline: { text: "● 离线（使用简易模式）", cls: "text-orange-200" },
};

function AiSection() {
  const {
    mode, baseUrl, model, status, installed, ramGb,
    gatewayUrl, gatewayKey, gatewayModel, gatewayNote, gatewayTest, gatewayModels,
    setMode, setBaseUrl, setModel, checkOllama,
    setGatewayUrl, setGatewayKey, setGatewayModel, checkGateway, testGatewayChat,
  } = useAiStore();

  // ao abrir, verifica a conexão do provider ativo uma vez
  useEffect(() => {
    if (mode === "ollama") void checkOllama();
    if (mode === "gateway") void checkGateway();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const st = STATUS_LABEL[status] ?? STATUS_LABEL.unknown!;
  const models = describeModels({ ramGb, installed });
  const best = pickBestModel({ ramGb, installed });

  return (
    <section>
      <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
        宠物的智能
      </h3>

      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setMode("mock")}
          className={`flex-1 rounded-xl border px-2 py-2 text-xs transition ${
            mode === "mock"
              ? "border-luma-accent bg-luma-accent/15 text-luma-ink"
              : "border-white/10 bg-white/[0.05] text-luma-muted hover:bg-white/[0.1]"
          }`}
        >
          🌙 简易（离线）
        </button>
        <button
          type="button"
          onClick={() => setMode("ollama")}
          className={`flex-1 rounded-xl border px-2 py-2 text-xs transition ${
            mode === "ollama"
              ? "border-luma-accent bg-luma-accent/15 text-luma-ink"
              : "border-white/10 bg-white/[0.05] text-luma-muted hover:bg-white/[0.1]"
          }`}
        >
          🧠 本地 Ollama
        </button>
        <button
          type="button"
          onClick={() => setMode("gateway")}
          className={`flex-1 rounded-xl border px-2 py-2 text-xs transition ${
            mode === "gateway"
              ? "border-luma-accent bg-luma-accent/15 text-luma-ink"
              : "border-white/10 bg-white/[0.05] text-luma-muted hover:bg-white/[0.1]"
          }`}
        >
          🌐 单位网关
        </button>
      </div>

      {mode === "ollama" && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <p className="text-[11px] leading-relaxed text-luma-muted">
            100% 在你的电脑上运行。需要{" "}
            <b className="text-luma-ink">Ollama</b> 正在运行并已下载模型（例如：<code>ollama run phi3:mini</code>）。
          </p>
          <label className="text-[10px] text-luma-muted">地址</label>
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="http://localhost:11434"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <label className="text-[10px] text-luma-muted">模型</label>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="phi3:mini"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <div className="flex items-center justify-between">
            <span className={`text-[11px] ${st.cls}`}>{st.text}</span>
            <button
              type="button"
              onClick={() => void checkOllama()}
              className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] text-luma-ink transition hover:bg-white/[0.1]"
            >
              测试连接
            </button>
          </div>

          {/* Model Manager */}
          <div className="mt-1 border-t border-white/10 pt-2">
            <p className="mb-1 text-[11px] text-luma-muted">
              模型（你的内存约 {ramGb} GB）。💡 {best.reason}
            </p>
            <div className="flex flex-col gap-1">
              {models.map((m) => {
                const active = m.id === model;
                return (
                  <div
                    key={m.id}
                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${
                      active
                        ? "border-luma-accent/50 bg-luma-accent/10"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] text-luma-ink">
                        {m.name}
                        {m.id === best.recommend && (
                          <span className="ml-1 text-[9px] text-emerald-300">推荐</span>
                        )}
                      </p>
                      <p className="text-[9px] text-luma-muted">
                        {m.sizeGb} GB · 需要约 {m.ramGb} GB 内存 · {m.note}
                      </p>
                    </div>
                    {!m.fitsRam ? (
                      <span className="shrink-0 text-[9px] text-orange-200">内存不够</span>
                    ) : m.installed ? (
                      active ? (
                        <span className="shrink-0 text-[10px] text-luma-accent">使用中</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setModel(m.id)}
                          className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-[10px] text-luma-ink hover:bg-white/20"
                        >
                          使用
                        </button>
                      )
                    ) : (
                      <span
                        className="shrink-0 cursor-help text-[9px] text-luma-muted"
                        title={`在终端执行：ollama pull ${m.id}`}
                      >
                        ⬇ 下载
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-1 text-[9px] text-luma-muted/70">
              下载模型：在终端执行 <code>ollama pull &lt;模型名&gt;</code>。
            </p>
          </div>
        </div>
      )}

      {mode === "gateway" && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <p className="text-[11px] leading-relaxed text-luma-muted">
            通过 OpenAI 兼容网关（如 New API）调用模型。对话请求会发送到网关服务器，
            <b className="text-luma-ink">请不要输入敏感信息</b>；长期记忆仍只保存在本机。
          </p>
          <label className="text-[10px] text-luma-muted">Base URL（可写到端口，会自动补 /v1）</label>
          <input
            value={gatewayUrl}
            onChange={(e) => setGatewayUrl(e.target.value)}
            placeholder="例如 http://192.168.1.10:3000 或 .../v1"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <label className="text-[10px] text-luma-muted">API Key</label>
          <input
            type="password"
            value={gatewayKey}
            onChange={(e) => setGatewayKey(e.target.value)}
            placeholder="粘贴你的网关令牌"
            autoComplete="off"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <label className="text-[10px] text-luma-muted">模型（准确 id，可从下方列表点选）</label>
          <input
            list="luma-gateway-models"
            value={gatewayModel}
            onChange={(e) => setGatewayModel(e.target.value)}
            placeholder="deepseek-v4.1-flash"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <datalist id="luma-gateway-models">
            {gatewayModels.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          {gatewayModels.length > 0 && (
            <div className="flex max-h-24 flex-wrap gap-1 overflow-auto">
              {gatewayModels.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setGatewayModel(m)}
                  className={`rounded-md px-2 py-0.5 text-[10px] transition ${
                    m === gatewayModel
                      ? "bg-luma-accent/25 text-luma-ink"
                      : "bg-white/[0.06] text-luma-muted hover:bg-white/[0.12]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${st.cls}`}>{st.text}</span>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => void checkGateway()}
                className="rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] text-luma-ink transition hover:bg-white/[0.1]"
              >
                测试连接并获取模型
              </button>
              <button
                type="button"
                onClick={() => void testGatewayChat()}
                className="rounded-lg border border-luma-accent/40 bg-luma-accent/15 px-2.5 py-1 text-[10px] text-luma-ink transition hover:bg-luma-accent/25"
              >
                发一条测试对话
              </button>
            </div>
          </div>
          {gatewayNote && (
            <p className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[10px] leading-relaxed text-luma-muted">
              {gatewayNote}
            </p>
          )}
          {gatewayTest && (
            <p className={`rounded-lg border px-2 py-1.5 text-[10px] leading-relaxed ${gatewayTest.startsWith("✓") ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100" : gatewayTest.startsWith("✗") ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-white/10 bg-white/[0.04] text-luma-muted"}`}>
              {gatewayTest}
            </p>
          )}
          <p className="text-[10px] leading-relaxed text-luma-muted/70">
            令牌只保存在本机（明文存储于本地数据库），请不要在公用电脑上使用；本项目的仓库里也不会包含令牌和网关地址。
          </p>
        </div>
      )}

      {mode === "mock" && (
        <p className="mt-1.5 px-1 text-[11px] text-luma-muted">
          预设的温暖回复。不需要服务器，随时可用。
        </p>
      )}
    </section>
  );
}

function MemorySection() {
  const memories = useMemoryStore((s) => s.memories);
  const summaries = useMemoryStore((s) => s.summaries);
  const remove = useMemoryStore((s) => s.remove);
  const addManual = useMemoryStore((s) => s.addManual);
  const clearSummaries = useMemoryStore((s) => s.clearSummaries);
  const [draft, setDraft] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const list = [...memories].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    const mem = addManual(text);
    if (mem) {
      setFlash("已记住 ✓");
      setDraft("");
    } else {
      setFlash("这条记忆已经存在了");
    }
  };

  const sourceLabel = (source: string) => {
    if (source === "manual") return "手动/日记";
    if (source === "conversation") return "对话";
    if (source === "habit") return "习惯";
    if (source === "mood") return "心情";
    return source;
  };

  return (
    <section>
      <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
        长期记忆
      </h3>
      <p className="mb-2 px-1 text-[11px] leading-relaxed text-luma-muted">
        这里保存着宠物记得的关于你的事（共 {memories.length} 条），聊天时会参考它们。你可以随时删除，或手动添加一条。
      </p>
      <div className="mb-2 flex gap-1.5">
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setFlash(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="手动添加一条记忆，例如：我喜欢喝美式咖啡"
          className="min-w-0 flex-1 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-xs text-luma-ink outline-none placeholder:text-luma-muted/60"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!draft.trim()}
          className="shrink-0 rounded-lg bg-gradient-to-r from-luma-accent to-luma-accent2 px-3 py-1.5 text-xs font-bold text-luma-bg0 transition hover:brightness-110 disabled:opacity-40"
        >
          记住
        </button>
      </div>
      {flash && <p className="mb-2 px-1 text-[10px] text-luma-muted">{flash}</p>}

      <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-1">
        {list.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-center text-[11px] text-luma-muted">
            还没有记忆。多和它聊聊，或者在上面手动添加一条。
          </p>
        ) : (
          list.map((m) => (
            <div
              key={m.id}
              className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-[12px] leading-relaxed text-luma-ink">
                  {m.content}
                </p>
                <p className="mt-0.5 text-[9px] text-luma-muted">
                  {sourceLabel(m.source)} · {new Date(m.createdAt).toLocaleDateString("zh-CN")} · 重要度 {m.importance}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(m.id)}
                aria-label="删除这条记忆"
                title="删除"
                className="shrink-0 text-sm text-luma-muted transition hover:text-red-300"
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>

      {summaries.length > 0 && (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-luma-ink">
              对话摘要（{summaries.length}）
            </p>
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="text-[10px] text-luma-muted transition hover:text-red-300"
            >
              清空摘要
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            {summaries.map((s) => (
              <p key={s.id} className="text-[11px] leading-relaxed text-luma-muted">
                · {s.summary}
              </p>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="清空对话摘要"
        message={"确定清空全部对话摘要吗？\n\n长期记忆和聊天记录不受影响。"}
        confirmLabel="清空摘要"
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          clearSummaries();
        }}
      />
    </section>
  );
}

function StartupSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void isAutostartEnabled().then(setEnabled);
  }, []);

  const toggle = async () => {
    const next = !(enabled ?? false);
    const res = await setAutostartEnabled(next);
    if (res.ok) {
      setEnabled(next);
      setMsg(next ? "已开启：登录 Windows 后会自动启动 LUMA" : "已关闭开机自启");
    } else {
      setMsg(`设置失败：${res.error ?? "未知错误"}`);
    }
  };

  return (
    <section>
      <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">开机自启</h3>
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
        <div className="min-w-0">
          <p className="text-[12px] text-luma-ink">登录 Windows 后自动启动 LUMA</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-luma-muted">
            {enabled === null ? "检测中……" : enabled ? "当前：已开启" : "当前：未开启"}
            {msg ? ` · ${msg}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void toggle()}
          disabled={enabled === null}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-40 ${
            enabled
              ? "border border-emerald-300/30 bg-emerald-400/15 text-emerald-200"
              : "bg-gradient-to-r from-luma-accent to-luma-accent2 text-luma-bg0"
          }`}
        >
          {enabled ? "关闭" : "开启"}
        </button>
      </div>
      <p className="mt-1.5 px-1 text-[10px] leading-relaxed text-luma-muted/70">
        开发模式下绑定的是当前的调试程序路径；正式安装版请安装后再开启。
      </p>
    </section>
  );
}

function ArtSection() {
  const style = useArtStore((s) => s.style);
  const setStyle = useArtStore((s) => s.setStyle);

  const opts: { id: "vector" | "ai"; label: string; desc: string }[] = [
    { id: "vector", label: "✏️ 矢量", desc: "用代码画出的可爱形象，轻量、始终可用（默认）。" },
    { id: "ai", label: "🎨 精致画风（AI）", desc: "角色有立绘/插画时使用；没有时自动回退到矢量画风。" },
  ];

  return (
    <section>
      <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
        角色画风
      </h3>
      <div className="flex gap-2">
        {opts.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setStyle(o.id)}
            aria-pressed={style === o.id}
            className={`flex-1 rounded-xl border px-3 py-2 text-left text-sm transition ${
              style === o.id
                ? "border-luma-accent bg-luma-accent/15 text-luma-ink"
                : "border-white/10 bg-white/[0.05] text-luma-muted hover:bg-white/[0.1]"
            }`}
          >
            <b className="block">{o.label}</b>
            <span className="text-[10px] text-luma-muted">{o.desc}</span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 px-1 text-[10px] text-luma-muted/70">
        随时可以切换，两种画风都保留。精致画风可通过扩展包（Plugin Engine）获得；详见 CONTRIBUTING。
      </p>
    </section>
  );
}

const SYNC_MODES: { id: SyncMode; label: string; desc: string }[] = [
  { id: "local", label: "🔒 本地", desc: "100% 离线，什么都不离开你的电脑（默认）。" },
  { id: "hybrid", label: "🔁 混合", desc: "本地为准，云端作为备份。" },
  { id: "cloud", label: "☁️ 云端", desc: "全部镜像到同步服务器。" },
];

const SYNC_STATUS: Record<string, string> = {
  idle: "text-luma-muted",
  syncing: "text-amber-200",
  ok: "text-emerald-300",
  offline: "text-orange-200",
  error: "text-red-300",
};

function SyncSection() {
  const { mode, baseUrl, token, status, message, lastSyncAt, setMode, setBaseUrl, setToken, syncNow } =
    useSyncStore();

  return (
    <section>
      <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
        同步（可选）
      </h3>

      <div className="flex flex-col gap-1.5">
        {SYNC_MODES.map((m) => (
          <label
            key={m.id}
            className="flex cursor-pointer items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-[12px]"
          >
            <input
              type="radio"
              name="syncmode"
              checked={mode === m.id}
              onChange={() => setMode(m.id)}
              className="mt-0.5 accent-pink-400"
            />
            <span>
              <b className="text-luma-ink">{m.label}</b>
              <span className="block text-[11px] text-luma-muted">{m.desc}</span>
            </span>
          </label>
        ))}
      </div>

      {mode !== "local" && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <label className="text-[10px] text-luma-muted">同步服务器</label>
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="http://localhost:4000"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <label className="text-[10px] text-luma-muted">访问令牌（可选，对应服务端 LUMA_SYNC_TOKEN）</label>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="留空表示服务端未启用令牌"
            autoComplete="off"
            className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none"
          />
          <div className="flex items-center justify-between">
            <span className={`text-[11px] ${SYNC_STATUS[status] ?? "text-luma-muted"}`}>
              {message || (lastSyncAt ? `上次同步：${new Date(lastSyncAt).toLocaleString("zh-CN")}` : "—")}
            </span>
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={status === "syncing"}
              className="rounded-lg bg-gradient-to-r from-luma-accent to-luma-accent2 px-3 py-1 text-[11px] font-bold text-luma-bg0 transition hover:brightness-110 disabled:opacity-50"
            >
              立即同步
            </button>
          </div>
          <p className="text-[10px] text-luma-muted/70">
            用 <code>LUMA-api.bat</code> 启动服务端。聊天和日记只有在你选择同步时才会同步 —— 默认从不同步。
          </p>
        </div>
      )}
    </section>
  );
}
