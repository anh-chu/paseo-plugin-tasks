import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contribute from "../index.server";
import { createApiStore } from "../server/domain";

// Paseo revokes a handler's `paseo` when the handler returns.
const revoked = new Proxy({}, {
  get() {
    throw new Error("Caller-scoped context.paseo cannot be used after its handler returned");
  },
});

describe("plugin client", () => {
  let dataDir: string;

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "tasks-plugin-client-"));
    vi.stubEnv("PASEO_TASKS_DATA_DIR", dataDir);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dataDir, { recursive: true, force: true });
  });

  it("answers the bridge through server.paseo, before and after a handler ran", async () => {
    const seed = createApiStore();
    seed.tasks.createProject({ name: "Linked", prefix: "LNK", color: "blue", linkedBbProjectId: "prj_1" });
    seed.db.close();

    const before = new Map<string, (event: unknown, context: unknown) => Promise<unknown>>();
    const refresh = vi.fn(async () => ({ agent: { id: "agent-1" }, project: { projectKey: "prj_1" } }));
    const cleanup = contribute({
      paseo: {
        agents: { ref: () => ({ refresh }), list: async () => ({ entries: [] }) },
        projects: { list: async () => ({ projects: [] }) },
      },
      registerSettings: () => ({ read: async () => ({ status: "invalid", revision: "0", error: "" }) }),
      before: (name: string, handler: never) => before.set(name, handler),
      on: () => {},
      handle: () => {},
    } as never);
    try {
      const bridgeFile = join(dataDir, "bridge.json");
      const { url, token } = await vi.waitFor(async () => JSON.parse(await readFile(bridgeFile, "utf8")));
      const context = async () => {
        const response = await fetch(`${url}/cli`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}` },
          body: JSON.stringify({ argv: ["context"], threadId: "agent-1" }),
        });
        return ((await response.json()) as { stdout: string }).stdout;
      };

      expect(await context()).toContain("Folder project: LNK");
      await before.get("agent.create")!({ request: { config: {} } }, { paseo: revoked });
      expect(await context()).toContain("Folder project: LNK");
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      await (cleanup as unknown as () => Promise<void>)();
    }
  });
});
