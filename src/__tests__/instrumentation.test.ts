import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../instrumentation";

const GOOD_SECRET = "test-only-auth-secret-".padEnd(40, "x");
const GOOD_KEY = Buffer.alloc(32, 7).toString("base64");

afterEach(() => {
  vi.unstubAllEnvs();
});

function productionServer(env: Record<string, string | undefined>) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("BETTER_AUTH_SECRET", GOOD_SECRET);
  vi.stubEnv("ENCRYPTION_MASTER_KEY", GOOD_KEY);
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
}

describe("instrumentation register() (#53)", () => {
  it("lets a production server start when both secrets are usable", async () => {
    productionServer({});
    await expect(register()).resolves.toBeUndefined();
  });

  it("stops a production server without ENCRYPTION_MASTER_KEY", async () => {
    productionServer({ ENCRYPTION_MASTER_KEY: undefined });
    await expect(register()).rejects.toThrow(/ENCRYPTION_MASTER_KEY is not set/);
  });

  it("stops a production server without BETTER_AUTH_SECRET", async () => {
    productionServer({ BETTER_AUTH_SECRET: undefined });
    await expect(register()).rejects.toThrow(/BETTER_AUTH_SECRET is not set/);
  });

  it("skips the check in development", async () => {
    productionServer({ NODE_ENV: "development", BETTER_AUTH_SECRET: undefined, ENCRYPTION_MASTER_KEY: undefined });
    await expect(register()).resolves.toBeUndefined();
  });

  it("skips the check outside the Node.js runtime", async () => {
    productionServer({ NEXT_RUNTIME: "edge", ENCRYPTION_MASTER_KEY: undefined });
    await expect(register()).resolves.toBeUndefined();
  });
});
