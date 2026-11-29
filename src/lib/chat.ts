export type RegenerationMessage = {
  role: "user" | "assistant";
  content: string;
};

export type RegenerationContext<T extends RegenerationMessage> = {
  prompt: string;
  messagesBeforeTurn: T[];
};

/**
 * Build the conversation prefix for regenerating an assistant response.
 * The selected user turn is intentionally excluded so sendMessage appends it once.
 */
export function getRegenerationContext<T extends RegenerationMessage>(
  messages: readonly T[],
  assistantIndex: number
): RegenerationContext<T> | null {
  if (!Number.isInteger(assistantIndex) || assistantIndex < 0 || assistantIndex >= messages.length) {
    return null;
  }
  if (messages[assistantIndex]?.role !== "assistant") return null;

  for (let index = assistantIndex - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user") {
      return {
        prompt: message.content,
        messagesBeforeTurn: messages.slice(0, index)
      };
    }
  }
  return null;
}
