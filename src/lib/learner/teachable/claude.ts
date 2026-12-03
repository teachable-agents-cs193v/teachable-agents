import "server-only";
/**
 * Pip's model calls on Claude, through the official Anthropic SDK. Server-only: the key comes from
 * ANTHROPIC_API_KEY and never reaches the browser.
 *
 * Spend is capped. Every call's cost is estimated from its token usage and added to a running total;
 * once the total passes LLM_MAX_SPEND_USD, calls fail with a non-retryable error instead of spending
 * more. With LLM_SPEND_LEDGER set to a file path, the total is kept in that file, so the cap holds
 * across restarts and across separate test runs. The ledger is written atomically (temp file, then
 * rename); a ledger that exists but can't be read counts as at the cap, so a bad file never resets spend.
 *
 * Retries, in one place each: the SDK retries connection errors, 429s and 5xx (maxRetries: 2); this
 * class retries only a reply that isn't valid JSON (up to twice). Every error it throws is
 * non-retryable, so pipeline.ts's callJson doesn't multiply the attempts.
 */

import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { LlmError, stripFences, type ChatTurn, type JsonCallOptions, type JsonModel } from "./llm";

/** US$ per million tokens: input, output, cache read. */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
};

export const isClaudeModel = (model: string) => /^claude-/.test(model);

/** True when the model has a price in PRICES, which ClaudeModel needs to cap spend. */
export const hasClaudePrice = (model: string) => Object.hasOwn(PRICES, model);

export interface ClaudeConfig {
  model: string;
  apiKey?: string;
  /** Hard cap on estimated spend, in US$ (default: LLM_MAX_SPEND_USD, else 5). */
  maxSpendUsd?: number;
  /** File that keeps the running total across processes (default: LLM_SPEND_LEDGER, else none). */
  ledgerPath?: string;
  /** For tests: a client with the same `beta.messages.create` as the SDK's. */
  client?: Anthropic;
}

/** A reply that isn't JSON: the only failure ClaudeModel retries itself. */
class BadJsonError extends LlmError {}

/** Running estimated spend for this process when no ledger file is used. */
let processSpend = 0;

/** Spend so far. No ledger file yet = 0; a ledger that can't be read or parsed = Infinity (at the cap). */
export function readSpend(ledger: string | undefined): number {
  if (!ledger) return processSpend;
  let text: string;
  try {
    text = fs.readFileSync(ledger, "utf8");
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? 0 : Infinity;
  }
  try {
    const usd = Number(JSON.parse(text).usd);
    return Number.isFinite(usd) && usd >= 0 ? usd : Infinity;
  } catch {
    return Infinity;
  }
}

/** Adds to the total. Never throws: the call has already been paid for, so a failed write is logged. */
function addSpend(ledger: string | undefined, usd: number): void {
  if (!ledger) {
    processSpend += usd;
    return;
  }
  const total = readSpend(ledger) + usd;
  try {
    const tmp = `${ledger}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ usd: total }));
    fs.renameSync(tmp, ledger);
  } catch (error) {
    console.error(`[claude] could not write the spend ledger ${ledger}: ${(error as Error).message}`);
  }
}

/** LLM_MAX_SPEND_USD as a number (0 is allowed: it turns spending off), else 5. */
function capFromEnv(): number {
  const raw = process.env.LLM_MAX_SPEND_USD?.trim();
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value >= 0 ? value : 5;
}

export class ClaudeModel implements JsonModel {
  readonly name: string;
  /** Same shape as OpenAiCompatibleModel.usage, so the eval's pacing and reports work unchanged. */
  readonly usage: Record<string, { calls: number; prompt: number; cached: number; completion: number; usd: number }> = {};
  private readonly client: Anthropic;
  private readonly cap: number;
  private readonly ledger: string | undefined;

  constructor(config: ClaudeConfig) {
    if (!PRICES[config.model]) throw new Error(`No price known for ${config.model}; add it to PRICES before using it.`);
    this.name = config.model;
    this.client = config.client ?? new Anthropic({ apiKey: config.apiKey ?? process.env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 60_000 });
    this.cap = config.maxSpendUsd ?? capFromEnv();
    this.ledger = config.ledgerPath ?? (process.env.LLM_SPEND_LEDGER || undefined);
  }

  /** Estimated US$ spent so far (this process, or the ledger file). */
  spent(): number {
    return readSpend(this.ledger);
  }

  async completeJson(messages: ChatTurn[], options: JsonCallOptions): Promise<unknown> {
    // Only a reply that isn't JSON is retried here, up to twice. Everything thrown is non-retryable,
    // so callJson in pipeline.ts doesn't add attempts on top (the SDK already retried the transport).
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.once(messages, options);
      } catch (error) {
        if (error instanceof BadJsonError && attempt < 2) continue;
        if (error instanceof BadJsonError) throw new LlmError(error.message, false);
        throw error;
      }
    }
  }

  private async once(messages: ChatTurn[], options: JsonCallOptions): Promise<unknown> {
    if (this.spent() >= this.cap) {
      throw new LlmError(`${options.label}: spend cap of $${this.cap} reached; raise LLM_MAX_SPEND_USD to continue`, false);
    }
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const turns = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
    // Thinking tokens count toward max_tokens, so leave room above the visible answer's size.
    const maxTokens = Math.max(4000, (options.maxTokens ?? 1000) * 4);
    const sonnet = this.name.startsWith("claude-sonnet");

    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.client.beta.messages.create({
        model: this.name,
        max_tokens: maxTokens,
        system,
        messages: turns,
        output_config: { effort: options.reasoningEffort ?? "low" },
        // On a safety decline, Sonnet 5.5 reruns the request on the fallback model the API picks.
        ...(sonnet ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      });
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) {
        // Same shape as llm.ts's 429, so /turn shows the "at capacity" message with the wait when known.
        // The message carries "(retry after Ns)" like llm.ts's, which eval/pacedModel.ts reads.
        const seconds = Number(error.headers?.get("retry-after"));
        const known = Number.isFinite(seconds) && seconds > 0;
        throw new LlmError(`${options.label}: provider returned 429${known ? ` (retry after ${seconds}s)` : ""}`, false, { kind: "rate_limited", ...(known ? { retryAfterSeconds: seconds } : {}) });
      }
      if (error instanceof Anthropic.InternalServerError || error instanceof Anthropic.APIConnectionError) {
        // The SDK has already retried these (maxRetries: 2).
        throw new LlmError(`${options.label}: provider unavailable (${error.constructor.name})`, false);
      }
      if (error instanceof Anthropic.APIError) throw new LlmError(`${options.label}: provider returned ${error.status}`, false);
      throw error;
    }

    const u = response.usage;
    const price = PRICES[this.name];
    const usd =
      (u.input_tokens * price.input + (u.cache_read_input_tokens ?? 0) * price.cacheRead + (u.cache_creation_input_tokens ?? 0) * price.input * 1.25 + u.output_tokens * price.output) / 1e6;
    addSpend(this.ledger, usd);
    const used = (this.usage[options.label] ??= { calls: 0, prompt: 0, cached: 0, completion: 0, usd: 0 });
    used.calls += 1;
    used.prompt += u.input_tokens;
    used.cached += u.cache_read_input_tokens ?? 0;
    used.completion += u.output_tokens;
    used.usd += usd;

    if (response.stop_reason === "refusal") throw new LlmError(`${options.label}: the model declined`, false);
    // The same prompt would most likely hit max_tokens again: don't pay to retry it.
    if (response.stop_reason === "max_tokens") throw new LlmError(`${options.label}: response hit max_tokens`, false);
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    if (!text.trim()) throw new BadJsonError(`${options.label}: empty response`, true);
    try {
      return JSON.parse(stripFences(text));
    } catch {
      // Claude sometimes puts a sentence around the object: take the outermost {...}.
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      try {
        if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
      } catch {
        // fall through
      }
      // For debugging only: where to append replies that weren't JSON (off unless set).
      if (process.env.LLM_BAD_JSON_LOG) fs.appendFileSync(process.env.LLM_BAD_JSON_LOG, `--- ${options.label} (${response.stop_reason})\n${text}\n`);
      throw new BadJsonError(`${options.label}: response was not valid JSON`, true);
    }
  }
}
