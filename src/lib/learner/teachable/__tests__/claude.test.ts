import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaudeModel, hasClaudePrice, readSpend } from "../claude";
import { LlmError, type ChatTurn } from "../llm";
import { modelsFromEnv } from "../server";

/** A fake Anthropic client: each call takes the next answer (a response, or an error to throw). */
function fakeClient(answers: (object | Error)[]) {
  const create = vi.fn(async () => {
    const next = answers.shift();
    if (!next) throw new Error("no fake answer left");
    if (next instanceof Error) throw next;
    return next;
  });
  return { client: { beta: { messages: { create } } } as unknown as Anthropic, create };
}

const reply = (text: string, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "text", text }],
  usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
});

const messages: ChatTurn[] = [
  { role: "system", content: "Answer in JSON." },
  { role: "user", content: "Hi" },
];
const opts = { label: "reply" };
const model = (answers: (object | Error)[], extra: { maxSpendUsd?: number; ledgerPath?: string } = {}) => {
  const fake = fakeClient(answers);
  return { m: new ClaudeModel({ model: "claude-haiku-5-5", client: fake.client, maxSpendUsd: 10, ...extra }), create: fake.create };
};

/** The error a call fails with (the test fails if it succeeds). */
const failure = (p: Promise<unknown>) => p.then(() => { throw new Error("expected the call to fail"); }, (e: unknown) => e as LlmError);

afterEach(() => vi.unstubAllEnvs());

describe("ClaudeModel", () => {
  it("parses JSON, including JSON wrapped in a sentence", async () => {
    const { m } = model([reply('{"mood":"happy","text":"hi"}'), reply('Sure! Here it is: {"mood":"curious","text":"hm"} Hope that helps.')]);
    expect(await m.completeJson(messages, opts)).toEqual({ mood: "happy", text: "hi" });
    expect(await m.completeJson(messages, opts)).toEqual({ mood: "curious", text: "hm" });
  });

  it("retries a reply that isn't JSON at most twice, then fails without asking callers to retry", async () => {
    const { m, create } = model([reply("not json"), reply("still not"), reply("nope")]);
    const error = await failure(m.completeJson(messages, opts));
    expect(error).toBeInstanceOf(LlmError);
    expect(error.retryable).toBe(false);
    expect(create).toHaveBeenCalledTimes(3);
  });

  it("doesn't retry max_tokens, refusals or connection errors (the SDK already retried the transport)", async () => {
    for (const answer of [reply("{", "max_tokens"), reply("", "refusal"), new Anthropic.APIConnectionError({ message: "down" })]) {
      const { m, create } = model([answer]);
      const error = await failure(m.completeJson(messages, opts));
      expect(error).toBeInstanceOf(LlmError);
      expect(error.retryable).toBe(false);
      expect(create).toHaveBeenCalledTimes(1);
    }
  });

  it("turns a 429 into the 'at capacity' error, with the wait in the message for the eval's pacing", async () => {
    const limited = new Anthropic.RateLimitError(429, {}, "rate limited", new Headers({ "retry-after": "12" }));
    const { m } = model([limited]);
    const error = await failure(m.completeJson(messages, opts));
    expect(error).toBeInstanceOf(LlmError);
    expect(error.kind).toBe("rate_limited");
    expect(error.retryAfterSeconds).toBe(12);
    expect(error.retryable).toBe(false);
    // eval/pacedModel.ts reads the wait from the message.
    expect(/retry after (\d+(?:\.\d+)?)s/.exec(error.message)?.[1]).toBe("12");
  });

  it("refuses to call Claude once the spend cap is reached, and a cap of 0 blocks every call", async () => {
    // 1000 input + 100 output tokens on Haiku = $0.00015 per call. A fresh ledger keeps this test's total separate.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cap-"));
    const { m, create } = model([reply("{}"), reply("{}"), reply("{}")], { maxSpendUsd: 0.0002, ledgerPath: path.join(dir, "spend.json") });
    await m.completeJson(messages, opts); // $0.00015 spent
    await m.completeJson(messages, opts); // was under the cap before the call: allowed ($0.0003 spent)
    await expect(m.completeJson(messages, opts)).rejects.toThrow(/spend cap/);
    expect(create).toHaveBeenCalledTimes(2);
    const capped = model([reply("{}")], { maxSpendUsd: 0 });
    await expect(capped.m.completeJson(messages, opts)).rejects.toThrow(/spend cap/);
    expect(capped.create).not.toHaveBeenCalled();
    fs.rmSync(dir, { recursive: true });
  });

  it("reads LLM_MAX_SPEND_USD=0 as 0 (spending off), not the default", async () => {
    vi.stubEnv("LLM_MAX_SPEND_USD", "0");
    const fake = fakeClient([reply("{}")]);
    const m = new ClaudeModel({ model: "claude-haiku-5-5", client: fake.client });
    await expect(m.completeJson(messages, opts)).rejects.toThrow(/spend cap of \$0/);
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("keeps the ledger file safe: a missing file is $0, an unreadable one counts as at the cap, and writes replace it whole", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ledger-"));
    const ledger = path.join(dir, "spend.json");
    expect(readSpend(ledger)).toBe(0);

    const { m } = model([reply("{}")], { ledgerPath: ledger });
    await m.completeJson(messages, opts);
    expect(JSON.parse(fs.readFileSync(ledger, "utf8")).usd).toBeCloseTo(0.00015, 8);
    expect(fs.readdirSync(dir)).toEqual(["spend.json"]); // no temp file left behind

    fs.writeFileSync(ledger, '{"usd": 0.0'); // half-written
    expect(readSpend(ledger)).toBe(Infinity);
    const blocked = model([reply("{}")], { ledgerPath: ledger });
    await expect(blocked.m.completeJson(messages, opts)).rejects.toThrow(/spend cap/);
    expect(blocked.create).not.toHaveBeenCalled();
    fs.rmSync(dir, { recursive: true });
  });
});

describe("modelsFromEnv with Claude", () => {
  it("knows which models have a price", () => {
    expect(hasClaudePrice("claude-haiku-5-5")).toBe(true);
    expect(hasClaudePrice("claude-opus-5-5")).toBe(false);
  });

  it("runs without AI (scripted Pip) instead of failing every turn when a Claude model has no price", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-only-not-a-key");
    vi.stubEnv("LLM_MODEL_ASSESSOR", "claude-opus-5-5");
    vi.stubEnv("LLM_MODEL_PIP", "claude-opus-5-5");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(modelsFromEnv()).toBeNull();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("claude-opus-5-5 has no price"));
    error.mockRestore();
  });

  it("builds Claude models for priced names", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-only-not-a-key");
    vi.stubEnv("LLM_MODEL_ASSESSOR", "claude-haiku-5-5");
    vi.stubEnv("LLM_MODEL_PIP", "claude-haiku-5-5");
    const models = modelsFromEnv();
    expect(models?.pip).toBeInstanceOf(ClaudeModel);
    expect(models?.assessor.name).toBe("claude-haiku-5-5");
  });
});
