// Testy kontraktu createReviewerAgent + reviewDiff na atrapie modelu. Bez sieci i bez klucza.
import assert from "node:assert/strict";
import { test } from "node:test";
import { generateText, NoObjectGeneratedError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { createReviewerAgent, createReviewModel } from "./agent.ts";
import { SYSTEM_PROMPT } from "./prompts.ts";
import type { Review } from "./review-schema.ts";
import { MAX_DIFF_CHARS, reviewDiff } from "./review.ts";

const DIFF = "diff --git a/a.ts b/a.ts\n+export const a = 1;\n";

const REVIEW: Review = {
  implementationCorrectness: 9,
  idiomaticity: 8,
  complexity: 9,
  testRiskCoverage: 7,
  documentation: 8,
  securitySafety: 10,
  verdict: "pass",
  summary: "Zmiana jest w porządku.",
};

const OPENROUTER_USAGE = { cost: 0.0123, totalTokens: 30 };

// Atrapa modelu, która zawsze odpowiada podanym tekstem.
function mockModel(text: string = JSON.stringify(REVIEW)) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 20, text: 20, reasoning: undefined },
      },
      providerMetadata: { openrouter: { usage: OPENROUTER_USAGE } },
      warnings: [],
    }),
  });
}

test("poprawna odpowiedź JSON daje werdykt, tokeny i koszt z OpenRouter", async () => {
  const agent = createReviewerAgent({ model: mockModel() });

  const result = await reviewDiff(agent, DIFF);

  assert.deepEqual(result, {
    review: REVIEW,
    inputTokens: 10,
    outputTokens: 20,
    openrouter: OPENROUTER_USAGE,
  });
});

test("model dostaje domyślny prompt, diff, limit tokenów i format JSON", async () => {
  const model = mockModel();

  await reviewDiff(createReviewerAgent({ model }), DIFF);

  assert.equal(model.doGenerateCalls.length, 1);
  const [call] = model.doGenerateCalls;
  assert.ok(call);
  const [system, user] = call.prompt;
  assert.equal(call.prompt.length, 2);
  assert.ok(system?.role === "system");
  assert.equal(system.content, SYSTEM_PROMPT);
  assert.ok(user?.role === "user");
  assert.equal(user.content.length, 1);
  const [part] = user.content;
  assert.ok(part?.type === "text");
  assert.equal(part.text, DIFF);
  assert.equal(call.maxOutputTokens, 4000);
  assert.ok(call.responseFormat?.type === "json");
  assert.deepEqual(Object.keys(call.responseFormat.schema?.properties ?? {}), Object.keys(REVIEW));
});

test("nadpisane instructions trafiają do modelu", async () => {
  const model = mockModel();
  const instructions = "Inny prompt recenzenta.";

  await reviewDiff(createReviewerAgent({ model, instructions }), DIFF);

  const system = model.doGenerateCalls[0]?.prompt[0];
  assert.ok(system?.role === "system");
  assert.equal(system.content, instructions);
});

test("pusty diff rzuca błąd przed wywołaniem modelu", async () => {
  const model = mockModel();
  const agent = createReviewerAgent({ model });

  await assert.rejects(reviewDiff(agent, ""), /Pusty diff/);
  await assert.rejects(reviewDiff(agent, " \n\t "), /Pusty diff/);

  assert.equal(model.doGenerateCalls.length, 0);
});

test("odpowiedź niezgodna ze schematem kończy się błędem", async () => {
  const agent = createReviewerAgent({ model: mockModel(JSON.stringify({ ...REVIEW, verdict: "maybe" })) });

  await assert.rejects(reviewDiff(agent, DIFF), (error) => NoObjectGeneratedError.isInstance(error));
});

for (const [name, text] of [
  ["pusta odpowiedź", ""],
  ["ucięty JSON", '{"implementationCorrectness": 9'],
] as const) {
  test(`zużycie jest zgłaszane przy błędzie: ${name} po limicie tokenów`, async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: "text", text }],
        finishReason: { unified: "length", raw: undefined },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 4000, text: 4000, reasoning: undefined },
        },
        providerMetadata: { openrouter: { usage: OPENROUTER_USAGE } },
        warnings: [],
      }),
    });
    const reported: unknown[] = [];

    await assert.rejects(reviewDiff(createReviewerAgent({ model }), DIFF, (usage) => reported.push(usage)));

    assert.deepEqual(reported, [{ inputTokens: 10, outputTokens: 4000, openrouter: OPENROUTER_USAGE }]);
  });
}

test("ocena spoza całkowitego zakresu 1-10 kończy się błędem", async () => {
  for (const value of [0, 11, -5, 7.5]) {
    const text = JSON.stringify({ ...REVIEW, complexity: value });
    const agent = createReviewerAgent({ model: mockModel(text) });

    await assert.rejects(reviewDiff(agent, DIFF), (error) => NoObjectGeneratedError.isInstance(error), `${value}`);
  }
});

test("za duży diff rzuca błąd przed wywołaniem modelu", async () => {
  const model = mockModel();
  const agent = createReviewerAgent({ model });

  await assert.rejects(reviewDiff(agent, "a".repeat(MAX_DIFF_CHARS + 1)), /Diff za duży/);
  assert.equal(model.doGenerateCalls.length, 0);

  await reviewDiff(agent, "a".repeat(MAX_DIFF_CHARS));
  assert.equal(model.doGenerateCalls.length, 1);
  assert.ok(model.doGenerateCalls[0]?.abortSignal);
});

test("model z createReviewModel prosi OpenRouter o dane o koszcie", async (t) => {
  let body: unknown;
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    body = JSON.parse(String(init?.body));
    return Response.json({ error: { message: "stop", code: 400 } }, { status: 400 });
  });

  await assert.rejects(generateText({ model: createReviewModel("test-key"), prompt: "x" }), /stop/);

  assert.deepEqual((body as { usage?: unknown }).usage, { include: true });
});
