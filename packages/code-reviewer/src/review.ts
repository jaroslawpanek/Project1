// Recenzja jednego diffa: werdykt razem z danymi o koszcie. Niczego nie wypisuje.
import { randomUUID } from "node:crypto";
import type { LanguageModelUsage, ProviderMetadata } from "ai";
import type { ReviewerAgent } from "./agent.ts";
import type { Review } from "./review-schema.ts";

// Twarde limity: rozmiar wejścia (koszt) i czas wywołania.
export const MAX_DIFF_CHARS = 200_000;
const MAX_TITLE_CHARS = 300;
const MAX_BODY_CHARS = 4000;
const TIMEOUT_MS = 120_000;

export type ReviewInput = { diff: string; title?: string; body?: string };

function truncate(text: string, limit: number) {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).toWellFormed()}\n[przycięto do ${limit} znaków]`;
}

// Losowy identyfikator: treść PR-a nie może podrobić granicy sekcji.
function buildPrompt({ diff, title, body }: ReviewInput) {
  const boundary = randomUUID();
  const section = (name: string, content: string) =>
    `<${name}-${boundary}>\n${content}\n</${name}-${boundary}>`;

  return [
    title?.trim() && section("pr-title", truncate(title, MAX_TITLE_CHARS)),
    body?.trim() && section("pr-description", truncate(body, MAX_BODY_CHARS)),
    section("diff", diff),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function toUsage(step: { usage: LanguageModelUsage; providerMetadata: ProviderMetadata | undefined }) {
  return {
    inputTokens: step.usage.inputTokens,
    outputTokens: step.usage.outputTokens,
    openrouter: step.providerMetadata?.openrouter?.usage,
  };
}

// onUsage dostaje zużycie także wtedy, gdy odczyt werdyktu potem zawiedzie.
export async function reviewDiff(
  agent: ReviewerAgent,
  input: ReviewInput,
  onUsage?: (usage: ReturnType<typeof toUsage>) => void,
) {
  const { diff } = input;
  if (!diff.trim()) {
    throw new Error("Pusty diff: nie ma czego recenzować.");
  }

  if (diff.length > MAX_DIFF_CHARS) {
    throw new Error(`Diff za duży: ${diff.length} znaków (limit ${MAX_DIFF_CHARS}).`);
  }

  const result = await agent.generate({
    prompt: buildPrompt(input),
    timeout: TIMEOUT_MS,
    onStepEnd: (step) => onUsage?.(toUsage(step)),
  });
  const review: Review = result.output;

  return {
    review,
    // Zużycie z finalStep jest pełne tylko przy jednym kroku.
    // Po dodaniu narzędzi trzeba je sumować po wszystkich krokach.
    ...toUsage(result.finalStep),
  };
}
