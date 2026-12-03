import "server-only";
/**
 * Minimal client for any OpenAI-compatible chat completions API
 * (Groq, Gemini's OpenAI endpoint, Ollama, OpenRouter...). Server-only: the
 * key comes from env vars and never reaches the browser.
 */

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface JsonCallOptions {
  /** Shown in errors and logs, e.g. "assessor". */
  label: string;
  temperature?: number;
  maxTokens?: number;
  /** For reasoning models such as gpt-oss. Ignored by providers that don't support it. */
  reasoningEffort?: "low" | "medium" | "high";
}

/** Anything that can answer a chat with a JSON object. Tests pass a fake. */
export interface JsonModel {
  readonly name: string;
  completeJson(messages: ChatTurn[], options: JsonCallOptions): Promise<unknown>;
}

/**
 * Why a call failed, for the student-facing message: "rate_limited" is the provider saying it's
 * out of capacity for us (HTTP 429: a per-minute rate limit or the daily quota); "other" is
 * anything else.
 */
export type LlmErrorKind = "rate_limited" | "other";

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  /** From the provider's Retry-After header, when it sent a number of seconds. */
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    readonly retryable: boolean,
    details: { kind?: LlmErrorKind; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "LlmError";
    this.kind = details.kind ?? "other";
    if (details.retryAfterSeconds !== undefined) this.retryAfterSeconds = details.retryAfterSeconds;
  }
}

/** True when the provider is out of capacity (rate limit or quota), however it was wrapped. */
export const isRateLimited = (error: unknown): error is LlmError => error instanceof LlmError && error.kind === "rate_limited";

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Per-request timeout. */
  timeoutMs?: number;
  /** Attempts per call, including the first. */
  attempts?: number;
  /** Longest wait between attempts after a rate limit (default 30s, enough for a per-minute limit). A longer Retry-After, like a daily cap, fails at once. */
  maxRetryWaitMs?: number;
}

/**
 * Which job a model does. The assessor sees the answer key and makes the hard
 * judgments; "pip" covers the calls that only see Pip's notebook (reply, and
 * later note-taking and quizzes). Splitting them lets each run on its own
 * model, and free tiers give every model its own quota.
 */
export type ModelRole = "assessor" | "pip";

const ROLE_MODEL_ENV: Record<ModelRole, string> = { assessor: "LLM_MODEL_ASSESSOR", pip: "LLM_MODEL_PIP" };

/**
 * Reads LLM_BASE_URL, LLM_API_KEY and LLM_MODEL. Returns null when any is missing.
 * With a role, LLM_MODEL_ASSESSOR or LLM_MODEL_PIP overrides LLM_MODEL for that role.
 */
export function llmConfigFromEnv(env: Record<string, string | undefined> = process.env, role?: ModelRole): LlmConfig | null {
  const baseUrl = env.LLM_BASE_URL?.trim();
  const apiKey = env.LLM_API_KEY?.trim();
  const model = (role ? env[ROLE_MODEL_ENV[role]]?.trim() : undefined) || env.LLM_MODEL?.trim();
  if (!baseUrl || !apiKey || !model) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ""), apiKey, model };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Seconds to wait from a Retry-After header, capped so a request never hangs for long. */
function retryAfterMs(response: Response, attempt: number, cap: number): number {
  const header = Number(response.headers.get("retry-after"));
  const backoff = 1000 * 2 ** attempt;
  const base = Number.isFinite(header) && header > 0 ? Math.max(header * 1000, backoff) : backoff;
  return Math.min(base, cap);
}

export class OpenAiCompatibleModel implements JsonModel {
  readonly name: string;
  /** Tokens used so far by this client, per call label (for the eval report and quota planning). */
  readonly usage: Record<string, { calls: number; prompt: number; cached: number; completion: number }> = {};

  constructor(
    private readonly config: LlmConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.name = config.model;
  }

  async completeJson(messages: ChatTurn[], options: JsonCallOptions): Promise<unknown> {
    const attempts = this.config.attempts ?? 3;
    let lastError: LlmError | null = null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        return await this.once(messages, options, attempt);
      } catch (error) {
        lastError = error instanceof LlmError ? error : new LlmError(String(error), true);
        if (!lastError.retryable || attempt === attempts - 1) break;
      }
    }
    throw lastError ?? new LlmError(`${options.label}: no response`, false);
  }

  private async once(messages: ChatTurn[], options: JsonCallOptions, attempt: number): Promise<unknown> {
    const body: Record<string, unknown> = {
      model: this.config.model,
      messages,
      response_format: { type: "json_object" },
      temperature: options.temperature ?? 0.7,
      max_completion_tokens: options.maxTokens ?? 1200,
    };
    if (options.reasoningEffort && /gpt-oss/i.test(this.config.model)) body.reasoning_effort = options.reasoningEffort;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 30_000);
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      throw new LlmError(`${options.label}: request failed (${(error as Error).name})`, true);
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 429 || response.status >= 500) {
      const retryAfter = response.headers.get("retry-after");
      const cap = this.config.maxRetryWaitMs ?? 30_000;
      // Retry-After tells a per-minute limit (seconds) from a daily one (minutes or more).
      const hint = retryAfter ? ` (retry after ${retryAfter}s)` : "";
      const message = `${options.label}: provider returned ${response.status}${hint}`;
      const seconds = Number(retryAfter);
      const details =
        response.status === 429
          ? { kind: "rate_limited" as const, ...(retryAfter && Number.isFinite(seconds) && seconds > 0 ? { retryAfterSeconds: seconds } : {}) }
          : {};
      // A wait longer than we're willing to sleep (e.g. the daily token cap) won't
      // clear by retrying, so fail now instead of burning every attempt.
      if (seconds * 1000 > cap) throw new LlmError(message, false, details);
      await sleep(retryAfterMs(response, attempt, cap));
      throw new LlmError(message, true, details);
    }
    if (!response.ok) {
      // Never include the response body: some providers echo request headers.
      throw new LlmError(`${options.label}: provider returned ${response.status}`, response.status === 400);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
    };
    const used = (this.usage[options.label] ??= { calls: 0, prompt: 0, cached: 0, completion: 0 });
    used.calls += 1;
    used.prompt += data.usage?.prompt_tokens ?? 0;
    // Prompt-cache hits, where the provider reports them (Groq does for gpt-oss).
    used.cached += data.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    used.completion += data.usage?.completion_tokens ?? 0;
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new LlmError(`${options.label}: empty response`, true);
    }
    try {
      return JSON.parse(stripFences(content));
    } catch {
      throw new LlmError(`${options.label}: response was not valid JSON`, true);
    }
  }
}

/** Some models wrap JSON in ``` fences even in JSON mode. */
export function stripFences(text: string): string {
  const trimmed = text.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match ? match[1] : trimmed;
}
