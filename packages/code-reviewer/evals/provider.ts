// Provider promptfoo: ten sam agent i tor recenzji co w CI, z modelem z config.modelId.
// Bez importów z "promptfoo": pakiet działa przez npx i nie jest zainstalowany, więc typy są lokalne.
import { APICallError, RetryError } from "ai";
import { createReviewerAgent, createReviewModel, DEFAULT_MODEL } from "../src/agent.ts";
import { reviewDiff } from "../src/review.ts";

type ProviderOptions = { config?: { modelId?: string } };
type CallContext = { vars?: Record<string, unknown> };

type Usage = { inputTokens: number | undefined; outputTokens: number | undefined; openrouter: unknown };

function toMetrics({ inputTokens, outputTokens, openrouter }: Usage) {
  const cost = (openrouter as { cost?: unknown } | undefined)?.cost;
  return {
    cost: typeof cost === "number" ? cost : undefined,
    tokenUsage: {
      prompt: inputTokens,
      completion: outputTokens,
      total: (inputTokens ?? 0) + (outputTokens ?? 0),
    },
  };
}

export default class ReviewerProvider {
  private readonly modelId: string;

  constructor(options: ProviderOptions = {}) {
    this.modelId = options.config?.modelId ?? DEFAULT_MODEL;
  }

  id() {
    return `code-reviewer:${this.modelId}`;
  }

  // Argument prompt pomijamy: diff bierzemy z vars, więc szablony promptfoo nie mają na niego wpływu.
  async callApi(_prompt: string, context?: CallContext) {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) return { error: "Brak OPENROUTER_API_KEY." };

    const { diff, body } = context?.vars ?? {};
    if (typeof diff !== "string") return { error: "Brak vars.diff w przypadku testowym." };

    // onUsage zapisuje zużycie także wtedy, gdy odczyt werdyktu potem zawiedzie.
    let usage: Usage | undefined;
    try {
      const agent = createReviewerAgent({ model: createReviewModel(apiKey, this.modelId) });
      const { review, ...finalUsage } = await reviewDiff(
        agent,
        { diff, body: typeof body === "string" ? body : undefined },
        (step) => {
          usage = step;
        },
      );

      return { output: review, ...toMetrics(finalUsage) };
    } catch (error) {
      // Bez całego obiektu błędu: APICallError niesie treść żądania.
      const cause = RetryError.isInstance(error) ? error.lastError : error;
      const status = APICallError.isInstance(cause) ? ` (HTTP ${cause.statusCode})` : "";
      const reason = cause instanceof Error ? `${cause.name}: ${cause.message}` : "nieznany błąd";
      const tokens = usage?.outputTokens === undefined ? "" : ` [tokeny wyjścia: ${usage.outputTokens}]`;
      return { error: `${reason}${status}${tokens}`, ...(usage && toMetrics(usage)) };
    }
  }
}
