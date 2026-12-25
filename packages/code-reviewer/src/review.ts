// Recenzja jednego diffa: werdykt razem z danymi o koszcie. Niczego nie wypisuje.
import type { LanguageModelUsage, ProviderMetadata } from "ai";
import type { ReviewerAgent } from "./agent.ts";
import type { Review } from "./review-schema.ts";

// Twarde limity: rozmiar wejścia (koszt) i czas wywołania.
export const MAX_DIFF_CHARS = 200_000;
const TIMEOUT_MS = 120_000;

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
  diff: string,
  onUsage?: (usage: ReturnType<typeof toUsage>) => void,
) {
  if (!diff.trim()) {
    throw new Error("Pusty diff: nie ma czego recenzować.");
  }

  if (diff.length > MAX_DIFF_CHARS) {
    throw new Error(`Diff za duży: ${diff.length} znaków (limit ${MAX_DIFF_CHARS}).`);
  }

  const result = await agent.generate({
    prompt: diff,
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
