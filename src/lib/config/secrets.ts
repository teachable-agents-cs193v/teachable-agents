/**
 * Validation for the server's secrets, shared by the code that uses them (auth.ts,
 * fieldEncryption.ts) and the startup check in src/instrumentation.ts.
 *
 * Deliberately has no `import "server-only"`: instrumentation.ts runs outside React's
 * server layer, where that import throws. It holds no secrets itself, only the rules,
 * and reads process.env only when asked.
 */

/** The value in .env.example for both secrets; a copy of it in production would make the key public. */
export const PLACEHOLDER_SECRET = "replace-with-output-of-openssl-rand-base64-32";
const MIN_SECRET_LENGTH = 32;

/** Throws unless BETTER_AUTH_SECRET is set, long enough, and not the .env.example placeholder. */
export function assertUsableSecret(secret: string | undefined): asserts secret is string {
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set.");
  if (secret === PLACEHOLDER_SECRET) throw new Error("BETTER_AUTH_SECRET is still the .env.example placeholder.");
  if (secret.length < MIN_SECRET_LENGTH)
    throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
}

/** ENCRYPTION_MASTER_KEY is missing or isn't 32 bytes of base64. */
export class EncryptionKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionKeyError";
  }
}

const KEY_BYTES = 32;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Decodes ENCRYPTION_MASTER_KEY, or throws EncryptionKeyError unless it's exactly 32 bytes of base64. */
export function parseEncryptionKey(value: string | undefined): Buffer {
  const raw = value?.trim();
  if (!raw) throw new EncryptionKeyError("ENCRYPTION_MASTER_KEY is not set.");
  const key = BASE64.test(raw) ? Buffer.from(raw, "base64") : null;
  // Re-encoding catches lenient decoding; together these require exactly 32 bytes of base64.
  if (!key || key.length !== KEY_BYTES || key.toString("base64") !== raw) {
    throw new EncryptionKeyError("ENCRYPTION_MASTER_KEY must be 32 bytes, base64-encoded (openssl rand -base64 32).");
  }
  return key;
}

/**
 * In production, throws unless BETTER_AUTH_SECRET and ENCRYPTION_MASTER_KEY are usable (#53).
 * src/instrumentation.ts calls it once per server instance, so on Vercel a misconfigured
 * deploy answers 500 on every request instead of failing only on a student's first login or save.
 * Development and tests may run without them. Error messages name the variable, never its value.
 */
export function checkProductionSecrets(env: Record<string, string | undefined> = process.env): void {
  if (env.NODE_ENV !== "production") return;
  assertUsableSecret(env.BETTER_AUTH_SECRET);
  parseEncryptionKey(env.ENCRYPTION_MASTER_KEY);
}
