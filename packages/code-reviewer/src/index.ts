// Punkt wejścia recenzenta: diff na stdin, werdykt JSON na stdout, zużycie i koszt na stderr.
import { text } from "node:stream/consumers";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, Output } from "ai";
import { REVIEW_SCHEMA, SYSTEM_PROMPT } from "./review-schema.ts";

const DEFAULT_MODEL = "anthropic/claude-sonnet-5.6";
const MAX_OUTPUT_TOKENS = 4000;

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.error("Brak OPENROUTER_API_KEY. Skopiuj .env.example do .env i uzupełnij klucz.");
  process.exit(1);
}

const diff = process.stdin.isTTY ? "" : await text(process.stdin);
if (!diff.trim()) {
  console.error("Brak diffa na wejściu. Użycie: git diff | npm run --silent review");
  process.exit(1);
}

const openrouter = createOpenRouter({ apiKey });
const modelId = process.env.REVIEW_MODEL || DEFAULT_MODEL;

const result = await generateText({
  model: openrouter(modelId, { usage: { include: true } }),
  instructions: SYSTEM_PROMPT,
  prompt: diff,
  output: Output.object({ schema: REVIEW_SCHEMA }),
  maxOutputTokens: MAX_OUTPUT_TOKENS,
});

console.error(
  JSON.stringify({
    model: modelId,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    openrouter: result.finalStep.providerMetadata?.openrouter?.usage,
  }),
);
console.log(JSON.stringify(result.output, null, 2));
