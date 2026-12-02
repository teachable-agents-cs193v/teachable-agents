/**
 * Runs once when a Next.js server starts, before it handles any request (Next's
 * instrumentation hook; see node_modules/next/dist/docs/01-app/02-guides/instrumentation.md).
 *
 * In production, it refuses to start without a usable BETTER_AUTH_SECRET and
 * ENCRYPTION_MASTER_KEY (#53). Without this, a misconfigured deploy would look healthy and
 * fail only when a student first logged in or saved a session. Development and tests are
 * unaffected (the check only runs when NODE_ENV is "production"), and `next build` never
 * calls this hook.
 */
export async function register() {
  // Next calls register in every runtime; the checks use Node's Buffer.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkProductionSecrets } = await import("./lib/config/secrets");
  checkProductionSecrets();
}
