// Provider promptfoo: ten sam agent i tor recenzji co w CI, z modelem z config.modelId.
// Bez importów z "promptfoo": pakiet działa przez npx i nie jest zainstalowany, więc typy są lokalne.
import { APICallError, RetryError } from "ai";
import { createReviewerAgent, createReviewModel, DEFAULT_MODEL } from "../src/agent.ts";
import { reviewDiff } from "../src/review.ts";

type ProviderOptions = { config?: { modelId?: string } };
type CallContext = { vars?: Record<string, unknown> };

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

    try {
      const agent = createReviewerAgent({ model: createReviewModel(apiKey, this.modelId) });
      const { review, inputTokens, outputTokens, openrouter } = await reviewDiff(agent, {
        diff,
        body: typeof body === "string" ? body : undefined,
      });
      const cost = (openrouter as { cost?: unknown } | undefined)?.cost;

      return {
        output: review,
        cost: typeof cost === "number" ? cost : undefined,
        tokenUsage: {
          prompt: inputTokens,
          completion: outputTokens,
          total: (inputTokens ?? 0) + (outputTokens ?? 0),
        },
      };
    } catch (error) {
      // Bez całego obiektu błędu: APICallError niesie treść żądania.
      const cause = RetryError.isInstance(error) ? error.lastError : error;
      const status = APICallError.isInstance(cause) ? ` (HTTP ${cause.statusCode})` : "";
      const reason = cause instanceof Error ? `${cause.name}: ${cause.message}` : "nieznany błąd";
      return { error: `${reason}${status}` };
    }
  }
}
