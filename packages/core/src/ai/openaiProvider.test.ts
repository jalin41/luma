import { describe, it, expect, vi, afterEach } from "vitest";
import { OpenAICompatProvider, normalizeBaseUrl } from "./openaiProvider.js";
import type { GenerateRequest } from "@luma/shared";

const req: GenerateRequest = {
  system: "你是小LUMA",
  context: {} as GenerateRequest["context"],
  messages: [
    { role: "user", content: "你好" },
    { role: "pet", content: "嗨！" },
    { role: "user", content: "今天有点累" },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalizeBaseUrl", () => {
  it("remove espaços e barras finais", () => {
    expect(normalizeBaseUrl(" http://host:3000/v1/// ")).toBe("http://host:3000/v1");
  });
  it("completa /v1 quando só o host é informado", () => {
    expect(normalizeBaseUrl("http://host:3000")).toBe("http://host:3000/v1");
    expect(normalizeBaseUrl("http://host:3000/")).toBe("http://host:3000/v1");
    expect(normalizeBaseUrl("http://host:3000/api/v1")).toBe("http://host:3000/api/v1");
    expect(normalizeBaseUrl("")).toBe("");
  });
});

describe("OpenAICompatProvider", () => {
  it("envia mensagens mapeadas, auth e devolve o texto", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: " 我在呢 " } }] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const p = new OpenAICompatProvider({
      baseUrl: "http://host:3000/v1/",
      apiKey: "sk-test",
      model: "deepseek-v4.1-flash",
    });
    const r = await p.generate(req);

    expect(r.text).toBe("我在呢");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://host:3000/v1/chat/completions");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-test");
    const body = JSON.parse(String(init.body)) as {
      model: string;
      stream: boolean;
      messages: { role: string; content: string }[];
    };
    expect(body.model).toBe("deepseek-v4.1-flash");
    expect(body.stream).toBe(false);
    expect(body.messages).toEqual([
      { role: "system", content: "你是小LUMA" },
      { role: "user", content: "你好" },
      { role: "assistant", content: "嗨！" },
      { role: "user", content: "今天有点累" },
    ]);
  });

  it("usa reasoning_content quando content vem vazio", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ choices: [{ message: { content: "", reasoning_content: "思考后的回复" } }] }),
      ),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", model: "m" });
    const r = await p.generate(req);
    expect(r.text).toBe("思考后的回复");
  });

  it("401 vira erro legível com detalhe do gateway", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "invalid token" } }, 401)),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", apiKey: "bad", model: "m" });
    await expect(p.generate(req)).rejects.toThrow("API Key 无效或未授权（401）：invalid token");
  });

  it("404 vira erro legível", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "model not found" }, 404)));
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", model: "nope" });
    await expect(p.generate(req)).rejects.toThrow("接口路径或模型不存在（404）");
  });

  it("isAvailable é false sem baseUrl e true quando /models responde 200", async () => {
    const noUrl = new OpenAICompatProvider({ model: "m" });
    expect(await noUrl.isAvailable()).toBe(false);

    const fetchMock = vi.fn(async () => jsonResponse({ data: [{ id: "deepseek-v4.1-flash" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", apiKey: "k" });
    expect(await p.isAvailable()).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://host/v1/models");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");

    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "unauthorized" }, 401)));
    expect(await p.isAvailable()).toBe(false);
  });

  it("listModels devolve os ids do gateway", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ data: [{ id: "b" }, { id: "a" }, { id: "" }] })),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", apiKey: "k" });
    expect(await p.listModels()).toEqual(["b", "a"]);
  });

  it("listModels lança erro legível em 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "token invalid" } }, 401)),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", apiKey: "bad" });
    await expect(p.listModels()).rejects.toThrow("API Key 无效或未授权（401）");
  });

  it("stream 逐块解析 SSE 并拼接文本", async () => {
    const encoder = new TextEncoder();
    const sse = [
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"好"}}]}\n\n',
      "data: [DONE]\n\n",
    ];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of sse) controller.enqueue(encoder.encode(part));
        controller.close();
      },
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", apiKey: "k", model: "m" });
    const chunks: string[] = [];
    for await (const c of p.stream(req)) chunks.push(c);
    expect(chunks).toEqual(["你", "好"]);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).stream).toBe(true);
  });

  it("stream 处理末尾没有换行符的 data 行", async () => {
    const encoder = new TextEncoder();
    const sse = [
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"好"}}]}',
    ];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(sse.join("")));
        controller.close();
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status: 200 })),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", model: "m" });
    const chunks: string[] = [];
    for await (const c of p.stream(req)) chunks.push(c);
    expect(chunks).toEqual(["你", "好"]);
  });

  it("stream 遇到 [DONE] 后停止读取后续数据", async () => {
    const encoder = new TextEncoder();
    const sse = [
      'data: {"choices":[{"delta":{"content":"A"}}]}\n\n',
      "data: [DONE]\n\n",
      'data: {"choices":[{"delta":{"content":"B"}}]}\n\n',
    ];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(sse.join("")));
        controller.close();
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status: 200 })),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", model: "m" });
    const chunks: string[] = [];
    for await (const c of p.stream(req)) chunks.push(c);
    expect(chunks).toEqual(["A"]);
  });

  it("stream 在只有 reasoning_content 时回退输出推理文本", async () => {
    const encoder = new TextEncoder();
    const sse = [
      'data: {"choices":[{"delta":{"reasoning_content":"想一想"}}]}\n\n',
      'data: {"choices":[{"delta":{"reasoning_content":"再回复"}}]}\n\n',
      "data: [DONE]\n\n",
    ];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(sse.join("")));
        controller.close();
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status: 200 })),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", model: "m" });
    const chunks: string[] = [];
    for await (const c of p.stream(req)) chunks.push(c);
    expect(chunks).toEqual(["想一想再回复"]);
  });

  it("stream 在 401 时抛可读错误", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { message: "bad key" } }, 401)),
    );
    const p = new OpenAICompatProvider({ baseUrl: "http://host/v1", apiKey: "bad", model: "m" });
    let got = "";
    const run = async () => {
      for await (const c of p.stream(req)) got += c;
    };
    await expect(run()).rejects.toThrow("API Key 无效或未授权（401）");
    expect(got).toBe("");
  });
});
