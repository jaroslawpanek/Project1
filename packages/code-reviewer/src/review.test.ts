// Testy kontraktu createReviewerAgent + reviewDiff na atrapie modelu. Bez sieci i bez klucza.
import assert from "node:assert/strict";
import { test } from "node:test";
import { generateText, NoObjectGeneratedError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { createReviewerAgent, createReviewModel } from "./agent.ts";
import { SYSTEM_PROMPT } from "./prompts.ts";
import type { Review } from "./review-schema.ts";
import { MAX_DIFF_CHARS, reviewDiff } from "./review.ts";
import type { ReviewInput } from "./review.ts";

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

async function userPrompt(input: ReviewInput) {
  const model = mockModel();
  await reviewDiff(createReviewerAgent({ model }), input);
  const user = model.doGenerateCalls[0]?.prompt[1];
  assert.ok(user?.role === "user");
  const [part] = user.content;
  assert.ok(part?.type === "text");
  return part.text;
}

function boundaryOf(prompt: string) {
  const id = prompt.match(/<diff-([0-9a-f-]{36})>/)?.[1];
  assert.ok(id);
  return id;
}

test("poprawna odpowiedź JSON daje werdykt, tokeny i koszt z OpenRouter", async () => {
  const agent = createReviewerAgent({ model: mockModel() });

  const result = await reviewDiff(agent, { diff: DIFF });

  assert.deepEqual(result, {
    review: REVIEW,
    inputTokens: 10,
    outputTokens: 20,
    openrouter: OPENROUTER_USAGE,
  });
});

test("model dostaje domyślny prompt, diff, limit tokenów i format JSON", async () => {
  const model = mockModel();

  await reviewDiff(createReviewerAgent({ model }), { diff: DIFF });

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
  const id = boundaryOf(part.text);
  assert.equal(part.text, `<diff-${id}>\n${DIFF}\n</diff-${id}>`);
  assert.equal(call.maxOutputTokens, 4000);
  assert.ok(call.responseFormat?.type === "json");
  assert.deepEqual(Object.keys(call.responseFormat.schema?.properties ?? {}), Object.keys(REVIEW));
});

test("tytuł i opis trafiają do osobnych sekcji przed diffem", async () => {
  const prompt = await userPrompt({ diff: DIFF, title: "Dodaj a", body: "Nowa stała." });

  const id = boundaryOf(prompt);
  assert.equal(
    prompt,
    [
      `<pr-title-${id}>\nDodaj a\n</pr-title-${id}>`,
      `<pr-description-${id}>\nNowa stała.\n</pr-description-${id}>`,
      `<diff-${id}>\n${DIFF}\n</diff-${id}>`,
    ].join("\n\n"),
  );
});

test("pusty tytuł i opis nie tworzą sekcji", async () => {
  for (const extra of [{}, { title: "", body: "" }, { title: "  ", body: "\n" }]) {
    const prompt = await userPrompt({ diff: DIFF, ...extra });

    assert.doesNotMatch(prompt, /pr-title|pr-description/);
  }
});

test("tytuł i opis są przycinane z dopiskiem", async () => {
  const atLimit = await userPrompt({ diff: DIFF, title: "t".repeat(300), body: "b".repeat(4000) });
  assert.doesNotMatch(atLimit, /przycięto/);

  const over = await userPrompt({ diff: DIFF, title: "t".repeat(301), body: "b".repeat(4001) });
  assert.ok(over.includes(`\n${"t".repeat(300)}\n[przycięto do 300 znaków]\n`));
  assert.ok(over.includes(`\n${"b".repeat(4000)}\n[przycięto do 4000 znaków]\n`));
});

test("identyfikator granicy jest inny przy każdym wywołaniu", async () => {
  const ids = [await userPrompt({ diff: DIFF }), await userPrompt({ diff: DIFF })].map(boundaryOf);

  assert.notEqual(ids[0], ids[1]);
});

test("nadpisane instructions trafiają do modelu", async () => {
  const model = mockModel();
  const instructions = "Inny prompt recenzenta.";

  await reviewDiff(createReviewerAgent({ model, instructions }), { diff: DIFF });

  const system = model.doGenerateCalls[0]?.prompt[0];
  assert.ok(system?.role === "system");
  assert.equal(system.content, instructions);
});

test("pusty diff rzuca błąd przed wywołaniem modelu", async () => {
  const model = mockModel();
  const agent = createReviewerAgent({ model });

  await assert.rejects(reviewDiff(agent, { diff: "" }), /Pusty diff/);
  await assert.rejects(reviewDiff(agent, { diff: " \n\t ", title: "Tytuł", body: "Opis" }), /Pusty diff/);

  assert.equal(model.doGenerateCalls.length, 0);
});

test("odpowiedź niezgodna ze schematem kończy się błędem", async () => {
  const agent = createReviewerAgent({ model: mockModel(JSON.stringify({ ...REVIEW, verdict: "maybe" })) });

  await assert.rejects(reviewDiff(agent, { diff: DIFF }), (error) => NoObjectGeneratedError.isInstance(error));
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

    await assert.rejects(reviewDiff(createReviewerAgent({ model }), { diff: DIFF }, (usage) => reported.push(usage)));

    assert.deepEqual(reported, [{ inputTokens: 10, outputTokens: 4000, openrouter: OPENROUTER_USAGE }]);
  });
}

test("ocena spoza całkowitego zakresu 1-10 kończy się błędem", async () => {
  for (const value of [0, 11, -5, 7.5]) {
    const text = JSON.stringify({ ...REVIEW, complexity: value });
    const agent = createReviewerAgent({ model: mockModel(text) });

    await assert.rejects(
      reviewDiff(agent, { diff: DIFF }),
      (error) => NoObjectGeneratedError.isInstance(error),
      `${value}`,
    );
  }
});

test("za duży diff rzuca błąd przed wywołaniem modelu", async () => {
  const model = mockModel();
  const agent = createReviewerAgent({ model });

  await assert.rejects(reviewDiff(agent, { diff: "a".repeat(MAX_DIFF_CHARS + 1) }), /Diff za duży/);
  assert.equal(model.doGenerateCalls.length, 0);

  await reviewDiff(agent, { diff: "a".repeat(MAX_DIFF_CHARS), body: "Opis" });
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
