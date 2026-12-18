// Servidor de sync do LUMA — Node HTTP puro (sem framework, leve e offline).
// Rotas: GET /health, POST /sync/push, GET /sync/pull?entity=&since=.
// Store em memória por padrão (troca por Postgres no futuro). Veja docs/16.
//
// Segurança: por padrão escuta apenas em 127.0.0.1, aceita CORS só de origens
// locais/Tauri e limita o tamanho do corpo. Para expor na rede, defina HOST,
// ALLOWED_ORIGINS e (recomendado) LUMA_SYNC_TOKEN.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { InMemorySyncStore } from "./syncStore.js";
import type { OutboxEntry } from "@luma/shared";

const store = new InMemorySyncStore();
const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST?.trim() || "127.0.0.1";
const TOKEN = process.env.LUMA_SYNC_TOKEN?.trim() ?? "";
const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES ?? 2 * 1024 * 1024);
const ALLOWED_ORIGINS = new Set(
  (
    process.env.ALLOWED_ORIGINS ??
    [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:1420",
      "http://127.0.0.1:1420",
      "tauri://localhost",
      "http://tauri.localhost",
      "https://tauri.localhost",
    ].join(",")
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

function corsHeaders(req: IncomingMessage): Record<string, string> {
  const origin = req.headers.origin;
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

function send(
  req: IncomingMessage,
  res: ServerResponse,
  code: number,
  body: unknown,
): void {
  const data = JSON.stringify(body);
  res.writeHead(code, {
    "Content-Type": "application/json",
    ...corsHeaders(req),
  });
  res.end(data);
}

type BodyResult =
  | { ok: true; value: unknown }
  | { ok: false; code: number; error: string };

async function readBody(req: IncomingMessage): Promise<BodyResult> {
  const declared = Number(req.headers["content-length"] ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { ok: false, code: 413, error: "请求体过大" };
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    const buf = Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array);
    size += buf.length;
    if (size > MAX_BODY_BYTES) {
      return { ok: false, code: 413, error: "请求体过大" };
    }
    chunks.push(buf);
  }
  if (!chunks.length) return { ok: true, value: {} };
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { ok: false, code: 400, error: "JSON inválido" };
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders(req));
    res.end();
    return;
  }

  if (req.method === "GET" && url.pathname === "/health") {
    send(req, res, 200, { ok: true, service: "luma-sync", ts: new Date().toISOString() });
    return;
  }

  // Token opcional para rotas de sincronização (quando LUMA_SYNC_TOKEN está definido)
  if (TOKEN && url.pathname.startsWith("/sync")) {
    const auth = req.headers.authorization ?? "";
    if (auth !== `Bearer ${TOKEN}`) {
      send(req, res, 401, { error: "未授权：请检查同步令牌" });
      return;
    }
  }

  if (req.method === "POST" && url.pathname === "/sync/push") {
    const body = await readBody(req);
    if (!body.ok) {
      send(req, res, body.code, { error: body.error });
      return;
    }
    const data = body.value as { entity?: string; changes?: OutboxEntry[] } | null;
    if (!data || typeof data !== "object" || !data.entity || !Array.isArray(data.changes)) {
      send(req, res, 400, { error: "entity e changes[] obrigatórios" });
      return;
    }
    send(req, res, 200, store.push(data.entity, data.changes));
    return;
  }

  if (req.method === "GET" && url.pathname === "/sync/pull") {
    const entity = url.searchParams.get("entity");
    const since = Number(url.searchParams.get("since") ?? "0");
    if (!entity) {
      send(req, res, 400, { error: "entity obrigatório" });
      return;
    }
    send(req, res, 200, { entity, ...store.pull(entity, Number.isFinite(since) ? since : 0) });
    return;
  }

  send(req, res, 404, { error: "rota não encontrada" });
});

server.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`LUMA sync API ouvindo em http://${HOST}:${PORT}`);
  if (HOST !== "127.0.0.1" && HOST !== "localhost" && HOST !== "::1") {
    // eslint-disable-next-line no-console
    console.warn(
      TOKEN
        ? "Aviso: API exposta na rede (token habilitado)."
        : "Aviso: API exposta na rede SEM token — defina LUMA_SYNC_TOKEN.",
    );
  }
});
