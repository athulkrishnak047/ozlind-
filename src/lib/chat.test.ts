import { describe, expect, it } from "vitest";
import { getRegenerationContext } from "./chat";

describe("getRegenerationContext", () => {
  it("excludes the previous user turn so regeneration does not send it twice", () => {
    const messages = [
      { id: "u1", role: "user" as const, content: "First question" },
      { id: "a1", role: "assistant" as const, content: "First answer" },
      { id: "u2", role: "user" as const, content: "Second question" },
      { id: "a2", role: "assistant" as const, content: "Second answer" }
    ];

    expect(getRegenerationContext(messages, 3)).toEqual({
      prompt: "Second question",
      messagesBeforeTurn: messages.slice(0, 2)
    });
  });

  it("returns null when there is no preceding user turn or the target is not an assistant", () => {
    expect(getRegenerationContext([{ role: "assistant", content: "Answer" }], 0)).toBeNull();
    expect(getRegenerationContext([{ role: "user", content: "Question" }], 0)).toBeNull();
    expect(getRegenerationContext([], 0)).toBeNull();
  });
});
