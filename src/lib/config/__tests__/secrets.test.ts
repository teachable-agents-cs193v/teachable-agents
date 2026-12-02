import { describe, expect, it } from "vitest";
import { checkProductionSecrets, EncryptionKeyError, parseEncryptionKey, PLACEHOLDER_SECRET } from "../secrets";

// Test-only values, built at runtime so no key-shaped literal is committed.
const GOOD_SECRET = "test-only-auth-secret-".padEnd(40, "x");
const GOOD_KEY = Buffer.alloc(32, 7).toString("base64");
const prod = (overrides: Record<string, string | undefined>) => ({
  NODE_ENV: "production",
  BETTER_AUTH_SECRET: GOOD_SECRET,
  ENCRYPTION_MASTER_KEY: GOOD_KEY,
  ...overrides,
});

describe("checkProductionSecrets (#53)", () => {
  it("passes in production with a usable secret and key", () => {
    expect(() => checkProductionSecrets(prod({}))).not.toThrow();
  });

  it("does nothing outside production, even with no secrets at all", () => {
    expect(() => checkProductionSecrets({ NODE_ENV: "development" })).not.toThrow();
    expect(() => checkProductionSecrets({ NODE_ENV: "test" })).not.toThrow();
    expect(() => checkProductionSecrets({})).not.toThrow();
  });

  it.each([
    ["missing", undefined, /BETTER_AUTH_SECRET is not set/],
    ["the .env.example placeholder", PLACEHOLDER_SECRET, /placeholder/],
    ["too short", "too-short", /at least 32/],
  ])("fails in production when BETTER_AUTH_SECRET is %s", (_label, value, message) => {
    expect(() => checkProductionSecrets(prod({ BETTER_AUTH_SECRET: value }))).toThrow(message);
  });

  it.each([
    ["missing", undefined],
    ["the .env.example placeholder", PLACEHOLDER_SECRET],
    ["16 bytes", Buffer.alloc(16, 1).toString("base64")],
    ["33 bytes", Buffer.alloc(33, 1).toString("base64")],
  ])("fails in production when ENCRYPTION_MASTER_KEY is %s", (_label, value) => {
    expect(() => checkProductionSecrets(prod({ ENCRYPTION_MASTER_KEY: value }))).toThrow(EncryptionKeyError);
  });

  it("never puts a secret's value in the error message", () => {
    const shortKey = Buffer.alloc(16, 1).toString("base64");
    for (const env of [prod({ BETTER_AUTH_SECRET: "short-secret-value" }), prod({ ENCRYPTION_MASTER_KEY: shortKey })]) {
      try {
        checkProductionSecrets(env);
        expect.unreachable();
      } catch (error) {
        const message = (error as Error).message;
        expect(message).not.toContain("short-secret-value");
        expect(message).not.toContain(shortKey);
      }
    }
  });
});

describe("parseEncryptionKey", () => {
  it("returns the 32 decoded bytes", () => {
    expect(parseEncryptionKey(GOOD_KEY)).toEqual(Buffer.alloc(32, 7));
  });

  it("rejects non-canonical base64", () => {
    expect(() => parseEncryptionKey(`${GOOD_KEY}=`)).toThrow(EncryptionKeyError);
  });
});
