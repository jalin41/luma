import { afterEach, describe, expect, it, vi } from "vitest";
import { useMemoryStore } from "./memoryStore";
import { useHabitsStore } from "./habitsStore";
import { useSyncStore } from "./syncStore";

afterEach(() => {
  vi.unstubAllGlobals();
  useMemoryStore.setState({ memories: [], summaries: [] });
  useHabitsStore.setState({ logs: [], sparks: 0 });
  useSyncStore.setState({
    mode: "local",
    baseUrl: "http://localhost:4000",
    token: "",
    cursors: {},
    lastSyncAt: null,
    status: "idle",
    message: "",
  });
});

describe("sync pull 应用", () => {
  it("memoryStore.mergeRemote 按 id 合并并处理 deletedAt", () => {
    const s = useMemoryStore.getState();
    const added = s.mergeRemote([
      {
        id: "m1",
        userId: "local",
        content: "我喜欢咖啡",
        importance: 80,
        source: "manual",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      { id: "m2", content: "invalid source", importance: 10, source: "x" },
    ]);
    expect(added).toBe(2);
    const list = useMemoryStore.getState().memories;
    expect(list.find((m) => m.id === "m1")?.content).toBe("我喜欢咖啡");
    expect(list.find((m) => m.id === "m2")?.source).toBe("conversation");

    const removed = useMemoryStore
      .getState()
      .mergeRemote([{ id: "m1", deletedAt: "2026-01-02T00:00:00.000Z" }]);
    expect(removed).toBe(1);
    expect(useMemoryStore.getState().memories.some((m) => m.id === "m1")).toBe(false);
  });

  it("habitsStore.mergeRemoteLogs 去重并处理 deletedAt", () => {
    const h = useHabitsStore.getState();
    expect(h.mergeRemoteLogs([{ habitId: "water", date: "2026-01-01" }])).toBe(1);
    expect(h.mergeRemoteLogs([{ habitId: "water", date: "2026-01-01" }])).toBe(0);
    expect(h.mergeRemoteLogs([{ habitId: "bad-date", date: "nope" }])).toBe(0);
    expect(
      useHabitsStore.getState().mergeRemoteLogs([
        { habitId: "water", date: "2026-01-01", deletedAt: "2026-01-02T00:00:00Z" },
      ]),
    ).toBe(1);
    expect(useHabitsStore.getState().logs).toHaveLength(0);
  });

  it("syncNow 拉取远端记录并写入本地 stores", async () => {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/health")) return json({ ok: true });
      if (url.includes("/sync/pull")) {
        const entity = new URL(url).searchParams.get("entity");
        if (entity === "memories") {
          return json({
            entity,
            records: [
              {
                id: "remote-1",
                userId: "local",
                content: "远端记忆",
                importance: 60,
                source: "conversation",
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-01T00:00:00.000Z",
                syncVersion: 3,
              },
            ],
            cursor: 3,
          });
        }
        return json({
          entity,
          records: [
            {
              id: "water:2026-01-01",
              habitId: "water",
              date: "2026-01-01",
              updatedAt: "2026-01-01T00:00:00.000Z",
              syncVersion: 2,
            },
          ],
          cursor: 2,
        });
      }
      return json({ acked: [], cursor: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);

    useSyncStore.setState({ mode: "cloud", baseUrl: "http://localhost:4000", cursors: {} });
    await useSyncStore.getState().syncNow();

    expect(useSyncStore.getState().status).toBe("ok");
    expect(useMemoryStore.getState().memories.map((m) => m.id)).toContain("remote-1");
    expect(useHabitsStore.getState().logs).toEqual([{ habitId: "water", date: "2026-01-01" }]);
    expect(useSyncStore.getState().cursors).toMatchObject({ memories: 3, habit_logs: 2 });
  });
});
