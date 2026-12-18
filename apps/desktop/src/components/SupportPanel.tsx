// Aba Apoio — ponte OPCIONAL para ajuda real. Recursos por país (Help Hub),
// botões de pedir apoio (consentimento explícito) e rede de contatos.
// NUNCA compartilha conversa/diário/memórias. Veja docs/07-SAFETY-LAYER.md.
import { useMemo, useState } from "react";
import {
  getHelpProvider,
  decideAlert,
  buildAlert,
  type AlertKind,
} from "@luma/core";
import type { ContactRelation, EmergencyMode } from "@luma/shared";
import { useSupportStore } from "../stores/supportStore";
import { ConfirmDialog } from "./ConfirmDialog";

const RELATION_LABEL: Record<ContactRelation, string> = {
  family: "家人",
  friend: "朋友",
  partner: "伴侣",
  therapist: "心理咨询师",
  mentor: "导师",
  other: "其他",
};

const MODE_LABEL: Record<EmergencyMode, string> = {
  never: "从不发送提醒",
  suggest_only: "只提示我寻求帮助",
  ask_first: "发送前先问我",
  allow_selected: "允许发给选定联系人",
};

export function SupportPanel() {
  const { contacts, prefs, country, addContact, removeContact, setPrefs } =
    useSupportStore();
  const provider = useMemo(() => getHelpProvider(country), [country]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [pendingAlert, setPendingAlert] = useState<{ names: string; message: string } | null>(null);

  const handleAlert = (kind: AlertKind) => {
    const decision = decideAlert(kind, prefs, contacts);
    if (kind === "show_plan") {
      setFeedback(
        contacts.length
          ? "你的支持计划：" + contacts.map((c) => c.name).join("、") + "。"
          : "你还没有添加可信任的联系人。",
      );
      return;
    }
    if (decision.action === "suggest") {
      setFeedback(
        "要不要和信任的人聊聊，或者看看下面的求助资源？你不是一个人。💛",
      );
      return;
    }
    if (decision.action === "confirm") {
      const names = decision.contacts.map((c) => c.name).join("、");
      setPendingAlert({
        names,
        message: buildAlert(kind, decision.contacts).message,
      });
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1">
      {/* aviso */}
      <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 text-[11px] leading-relaxed text-luma-muted">
        LUMA 是陪伴与关怀，不能替代专业帮助。这里是通往真实支持的<b>可选</b>桥梁，
        未经你允许不会发送任何内容。
      </p>

      {/* botões de apoio */}
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          onClick={() => handleAlert("talk")}
          className="rounded-2xl bg-gradient-to-r from-luma-accent to-luma-accent2 px-3 py-2.5 text-sm font-bold text-luma-bg0 transition hover:brightness-110"
        >
          💬 我想找人说说话
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handleAlert("help")}
            className="flex-1 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-luma-ink transition hover:bg-white/[0.1]"
          >
            🆘 我需要帮助
          </button>
          <button
            type="button"
            onClick={() => handleAlert("show_plan")}
            className="flex-1 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-luma-ink transition hover:bg-white/[0.1]"
          >
            📋 我的支持计划
          </button>
        </div>
      </div>

      {feedback && (
        <p className="rounded-2xl border border-luma-accent/20 bg-luma-accent/10 p-2.5 text-[12px] text-luma-ink fade-up">
          {feedback}
        </p>
      )}

      {/* recursos do país */}
      <div>
        <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
          {provider.countryName}的求助资源
        </h3>
        <div className="space-y-2">
          {provider.resources.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-white/10 bg-white/[0.05] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-luma-ink">{r.name}</p>
                {r.phone && (
                  <a
                    href={`tel:${r.phone}`}
                    className="shrink-0 rounded-lg bg-emerald-400/15 px-2 py-0.5 text-xs font-bold text-emerald-200"
                  >
                    📞 {r.phone}
                  </a>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-luma-muted">{r.description}</p>
              {r.availability && (
                <p className="text-[10px] text-luma-muted/70">🕘 {r.availability}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* rede de apoio */}
      <div>
        <div className="mb-1.5 flex items-center justify-between px-1">
          <h3 className="text-xs font-semibold text-luma-ink">可信任的联系人</h3>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="text-xs text-luma-accent"
          >
            {showForm ? "收起" : "+ 添加"}
          </button>
        </div>

        {showForm && <ContactForm onAdd={(c) => { addContact(c); setShowForm(false); }} />}

        <div className="space-y-1.5">
          {contacts.length === 0 ? (
            <p className="px-1 text-[11px] text-luma-muted">
              可选：把你信任的人放在这里，随时能找到。
            </p>
          ) : (
            contacts.map((c) => (
              <div
                key={c.id}
                className="group flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] p-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-luma-ink">{c.name}</p>
                  <p className="text-[10px] text-luma-muted">
                    {RELATION_LABEL[c.relation]}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeContact(c.id)}
                  className="opacity-0 transition group-hover:opacity-100 text-luma-muted hover:text-red-300"
                  aria-label="移除联系人"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* preferências de emergência */}
      <div>
        <h3 className="mb-1.5 px-1 text-xs font-semibold text-luma-ink">
          当我求助时……
        </h3>
        <div className="space-y-1">
          {(Object.keys(MODE_LABEL) as EmergencyMode[]).map((mode) => (
            <label
              key={mode}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-[12px] text-luma-ink"
            >
              <input
                type="radio"
                name="emode"
                checked={prefs.mode === mode}
                onChange={() => setPrefs({ ...prefs, mode })}
                className="accent-pink-400"
              />
              {MODE_LABEL[mode]}
            </label>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAlert)}
        title="向支持者求助"
        message={
          pendingAlert
            ? `准备好的消息：\n“${pendingAlert.message}”\n\n发给：${pendingAlert.names}\n\n（只是复制到剪贴板帮你转发，LUMA 不会自动发送，也不会分享聊天记录或日记。）`
            : ""
        }
        confirmLabel="复制消息"
        cancelLabel="先不用"
        onCancel={() => {
          setPendingAlert(null);
          setFeedback("没关系，什么都没有发送。");
        }}
        onConfirm={() => {
          const alert = pendingAlert;
          setPendingAlert(null);
          if (!alert) return;
          const fallback = `好的。需要的时候，随时联系 ${alert.names}。💛`;
          if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
            void navigator.clipboard
              .writeText(alert.message)
              .then(() => setFeedback(`消息已复制，可以粘贴发给 ${alert.names}。💛`))
              .catch(() => setFeedback(fallback));
          } else {
            setFeedback(fallback);
          }
        }}
      />
    </div>
  );
}

function ContactForm({
  onAdd,
}: {
  onAdd: (c: { name: string; phone?: string; relation: ContactRelation; priority: number }) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relation, setRelation] = useState<ContactRelation>("friend");

  return (
    <div className="mb-2 flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="名字"
        className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none placeholder:text-luma-muted/60"
      />
      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="电话（可选）"
        className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-sm text-luma-ink outline-none placeholder:text-luma-muted/60"
      />
      <div className="flex gap-2">
        <select
          value={relation}
          onChange={(e) => setRelation(e.target.value as ContactRelation)}
          className="flex-1 rounded-lg bg-white/[0.06] px-2 py-1.5 text-sm text-luma-ink outline-none"
        >
          {(Object.keys(RELATION_LABEL) as ContactRelation[]).map((r) => (
            <option key={r} value={r} className="bg-luma-bg">
              {RELATION_LABEL[r]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            if (!name.trim()) return;
            onAdd({ name: name.trim(), phone: phone.trim() || undefined, relation, priority: 2 });
          }}
          className="rounded-lg bg-gradient-to-r from-luma-accent to-luma-accent2 px-3 py-1.5 text-sm font-bold text-luma-bg0"
        >
          保存
        </button>
      </div>
    </div>
  );
}
