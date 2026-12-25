// Konfiguracja recenzenta i modelu OpenRouter. Bez odczytu env i bez efektów ubocznych przy imporcie.
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { Output, ToolLoopAgent } from "ai";
import type { LanguageModel } from "ai";
import { SYSTEM_PROMPT } from "./prompts.ts";
import { REVIEW_SCHEMA } from "./review-schema.ts";

export const DEFAULT_MODEL = "anthropic/claude-sonnet-5.6";
const MAX_OUTPUT_TOKENS = 4000;

export function createReviewModel(apiKey: string, modelId: string = DEFAULT_MODEL) {
  const openrouter = createOpenRouter({ apiKey });
  return openrouter(modelId, { usage: { include: true } });
}

export function createReviewerAgent({
  model,
  instructions = SYSTEM_PROMPT,
}: {
  // Bez stringów: string skierowałby wywołanie przez Vercel AI Gateway zamiast OpenRouter.
  model: Exclude<LanguageModel, string>;
  instructions?: string;
}) {
  return new ToolLoopAgent({
    model,
    instructions,
    output: Output.object({ schema: REVIEW_SCHEMA }),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  });
}

export type ReviewerAgent = ReturnType<typeof createReviewerAgent>;
