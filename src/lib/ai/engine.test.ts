import { describe, expect, it, vi } from "vitest";
import type { ModelMessage } from "ai";
import type { ProviderCandidate } from "./providers";
import { createOzlindEngine, type EngineDependencies } from "./engine";

const gemini = { id: "gemini", modelId: "gemini-test", model: {} } as unknown as ProviderCandidate;
const groq = { id: "groq", modelId: "groq-test", model: {} } as unknown as ProviderCandidate;
const messages: ModelMessage[] = [{ role: "user", content: "Hello" }];

async function* chunks(values: string[]): AsyncGenerator<string> {
  for (const value of values) yield value;
}

async function* failsAfter(values: string[]): AsyncGenerator<string> {
  for (const value of values) yield value;
  throw new Error("private provider detail");
}

function makeDependencies(
  stream: EngineDependencies["stream"]
): EngineDependencies {
  return {
    getCandidates: () => [gemini, groq],
    stream,
    now: () => 1_000,
    timeout: () => new AbortController().signal
  };
}

describe("Ozlind Intelligence Engine", () => {
  it("fails over before the first token and emits a normalized lifecycle", async () => {
    const stream = vi.fn()
      .mockImplementationOnce(() => ({
        textStream: failsAfter([]),
        totalUsage: Promise.resolve({})
      }))
      .mockImplementationOnce(() => ({
        textStream: chunks(["Hello", " from Ozlind"]),
        totalUsage: Promise.resolve({ inputTokens: 4, outputTokens: 7, totalTokens: 11 })
      }));
    const run = createOzlindEngine(makeDependencies(stream));
    const events = [];
    for await (const event of run({
      messages,
      preferredProvider: "auto",
      signal: new AbortController().signal
    })) events.push(event);

    expect(stream).toHaveBeenCalledTimes(2);
    expect(events).toEqual([
      { type: "start", provider: "groq", model: "groq-test", fallback: true, timeToFirstTokenMs: 0 },
      { type: "delta", text: "Hello" },
      { type: "delta", text: " from Ozlind" },
      { type: "done", durationMs: 0, usage: { inputTokens: 4, outputTokens: 7, totalTokens: 11 } }
    ]);
  });

  it("never switches providers after partial output has been emitted", async () => {
    const stream = vi.fn()
      .mockImplementationOnce(() => ({
        textStream: failsAfter(["partial answer"]),
        totalUsage: Promise.resolve({})
      }))
      .mockImplementationOnce(() => ({
        textStream: chunks(["must not appear"]),
        totalUsage: Promise.resolve({})
      }));
    const run = createOzlindEngine(makeDependencies(stream));
    const events = [];
    for await (const event of run({
      messages,
      preferredProvider: "auto",
      signal: new AbortController().signal
    })) events.push(event);

    expect(stream).toHaveBeenCalledTimes(1);
    expect(events.map((event) => event.type)).toEqual(["start", "delta", "error"]);
    expect(events).toContainEqual(expect.objectContaining({
      type: "error",
      code: "STREAM_INTERRUPTED"
    }));
    expect(JSON.stringify(events)).not.toContain("private provider detail");
  });

  it("does not start a provider call for an already-aborted request", async () => {
    const stream = vi.fn();
    const controller = new AbortController();
    controller.abort();
    const run = createOzlindEngine(makeDependencies(stream));
    const events = [];
    for await (const event of run({
      messages,
      preferredProvider: "auto",
      signal: controller.signal
    })) events.push(event);

    expect(stream).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });
});
