/**
 * Runs once per server instance, before that instance handles its first request (Next's
 * instrumentation hook; see node_modules/next/dist/docs/01-app/02-guides/instrumentation.md).
 *
 * In production, it checks that BETTER_AUTH_SECRET and ENCRYPTION_MASTER_KEY are usable (#53).
 * What that means on Vercel: functions start on demand, so the check runs on the first request
 * to each new instance, not at deploy time. A deploy with a missing or invalid secret still
 * shows as healthy, and every request to it then answers 500 (the error is in the logs).
 * That's still better than the alternative: without this check, pages would load normally
 * and only a student's first login or save would fail.
 *
 * Development and tests are unaffected (the check only runs when NODE_ENV is "production"),
 * and `next build` never calls this hook.
 */
export async function register() {
  // Next calls register in every runtime; the checks use Node's Buffer.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkProductionSecrets } = await import("./lib/config/secrets");
  checkProductionSecrets();
}
