import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type ProviderId = "gemini" | "groq" | "openai" | "anthropic";
export type ProviderCandidate = {
  id: ProviderId;
  modelId: string;
  model: LanguageModel;
};

export function getProviderCandidates(preferred: "auto" | ProviderId): ProviderCandidate[] {
  const candidates: ProviderCandidate[] = [];
  const order: ProviderId[] = preferred === "auto"
    ? ["anthropic", "openai", "gemini", "groq"]
    : [preferred, ...(["anthropic", "openai", "gemini", "groq"] as ProviderId[]).filter((id) => id !== preferred)];

  for (const id of order) {
    if (id === "anthropic") {
      const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
      if (!apiKey) continue;
      const modelId = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-5";
      const anthropic = createAnthropic({ apiKey });
      candidates.push({ id, modelId, model: anthropic(modelId) });
    }

    if (id === "openai") {
      const apiKey = process.env.OPENAI_API_KEY?.trim();
      if (!apiKey) continue;
      const modelId = process.env.OPENAI_MODEL?.trim() || "gpt-4.1";
      const openai = createOpenAI({ apiKey });
      candidates.push({ id, modelId, model: openai(modelId) });
    }

    if (id === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) continue;
      const modelId = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
      const google = createGoogleGenerativeAI({ apiKey });
      candidates.push({ id, modelId, model: google(modelId) });
    }

    if (id === "groq") {
      const apiKey = process.env.GROQ_API_KEY?.trim();
      if (!apiKey) continue;
      const modelId = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
      const groq = createGroq({ apiKey });
      candidates.push({ id, modelId, model: groq(modelId) });
    }
  }

  return candidates;
}
