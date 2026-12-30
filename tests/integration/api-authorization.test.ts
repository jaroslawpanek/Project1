import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, type Account } from "./helpers/accounts";

// Cross-account API authorization (test-plan risks #4 and #7) over HTTP; ownership is always verified by
// re-reading through the owner's Data API client, never by trusting an API response.

interface Card {
  id: string;
  user_id: string;
  front: string;
  back: string;
  due_at: string;
  interval_days: number;
  ease_factor: number | string;
  repetitions: number;
}

const NOT_FOUND = "Nie znaleziono fiszki.";
const DAY_MS = 86_400_000;
const marker = `[api-authz ${Date.now()}]`;

const parseJson = (body: string): unknown => JSON.parse(body);

async function insertCard(owner: Account, suffix: string): Promise<Card> {
  const { data, error } = await owner.db
    .from("flashcards")
    .insert({ front: `${marker} ${suffix}`, back: `back ${suffix}` })
    .select()
    .single<Card>();
  if (error) throw new Error(`insertCard failed: ${error.message}`);
  owner.trackCards(data.id);
  return data;
}

async function readAs(owner: Account, id: string): Promise<Card | null> {
  const { data, error } = await owner.db.from("flashcards").select().eq("id", id).maybeSingle<Card>();
  if (error) throw new Error(`readAs failed: ${error.message}`);
  return data;
}

describe("API authorization across accounts", () => {
  let a: Account;
  let b: Account;

  beforeAll(async () => {
    [a, b] = await Promise.all([createAccount("authz-a"), createAccount("authz-b")]);
  });

  afterAll(async () => {
    await Promise.all([a.cleanup(), b.cleanup()]);
  });

  describe("rate", () => {
    it("B rating A's card gets the same 404 as an unknown id, and A's card is unchanged", async () => {
      const card = await insertCard(a, "rate-foreign");

      const foreign = await b.http.request("/api/flashcards/rate", {
        method: "POST",
        json: { id: card.id, grade: "good" },
      });
      const unknown = await b.http.request("/api/flashcards/rate", {
        method: "POST",
        json: { id: randomUUID(), grade: "good" },
      });

      expect(foreign.status).toBe(404);
      expect(parseJson(foreign.body)).toEqual({ error: NOT_FOUND });
      expect(foreign.status).toBe(unknown.status);
      expect(foreign.body).toBe(unknown.body);

      expect(await readAs(a, card.id)).toEqual(card);
    });

    it("A can rate their own card (control)", async () => {
      const card = await insertCard(a, "rate-own");

      const res = await a.http.request("/api/flashcards/rate", {
        method: "POST",
        json: { id: card.id, grade: "good" },
      });
      expect(res.status).toBe(200);

      const after = await readAs(a, card.id);
      expect(after?.repetitions).toBe(1);
      expect(after?.due_at).not.toBe(card.due_at);
    });
  });

  describe("update", () => {
    it("B editing A's card gets 404 and A's card is unchanged", async () => {
      const card = await insertCard(a, "update-foreign");

      const res = await b.http.request("/api/flashcards", {
        method: "PATCH",
        json: { id: card.id, front: "taken over", back: "taken over" },
      });
      expect(res.status).toBe(404);
      expect(parseJson(res.body)).toEqual({ error: NOT_FOUND });

      expect(await readAs(a, card.id)).toEqual(card);
    });

    it("A can edit their own card and the review schedule is kept (control)", async () => {
      const card = await insertCard(a, "update-own");
      const front = `${marker} update-own edited`;

      const res = await a.http.request("/api/flashcards", {
        method: "PATCH",
        json: { id: card.id, front: `  ${front}  `, back: "new back", interval_days: 99 },
      });
      expect(res.status).toBe(200);
      expect(parseJson(res.body)).toEqual({ id: card.id, front, back: "new back" });

      expect(await readAs(a, card.id)).toMatchObject({
        front,
        back: "new back",
        due_at: card.due_at,
        interval_days: card.interval_days,
        repetitions: card.repetitions,
      });
    });

    it("rejects an empty side and leaves the card unchanged", async () => {
      const card = await insertCard(a, "update-empty");

      const res = await a.http.request("/api/flashcards", {
        method: "PATCH",
        json: { id: card.id, front: "   ", back: "new back" },
      });
      expect(res.status).toBe(400);
      expect(await readAs(a, card.id)).toEqual(card);
    });
  });

  describe("delete", () => {
    it("B deleting A's card gets 404 and the card still exists for A", async () => {
      const card = await insertCard(a, "delete-foreign");

      const res = await b.http.request("/api/flashcards", { method: "DELETE", json: { ids: [card.id] } });
      expect(res.status).toBe(404);
      expect(parseJson(res.body)).toEqual({ error: NOT_FOUND });

      expect(await readAs(a, card.id)).toEqual(card);
    });

    it("B deleting [B's card, A's card] deletes only B's card", async () => {
      const aCard = await insertCard(a, "delete-mixed-a");
      const bCard = await insertCard(b, "delete-mixed-b");

      const res = await b.http.request("/api/flashcards", { method: "DELETE", json: { ids: [bCard.id, aCard.id] } });
      expect(res.status).toBe(200);
      expect(parseJson(res.body)).toEqual({ deleted: 1 });

      expect(await readAs(b, bCard.id)).toBeNull();
      expect(await readAs(a, aCard.id)).toEqual(aCard);
    });

    it("A can delete their own card (control)", async () => {
      const card = await insertCard(a, "delete-own");

      const res = await a.http.request("/api/flashcards", { method: "DELETE", json: { ids: [card.id] } });
      expect(res.status).toBe(200);
      expect(parseJson(res.body)).toEqual({ deleted: 1 });
      expect(await readAs(a, card.id)).toBeNull();
    });
  });
});

describe("client-supplied fields", () => {
  let a: Account;
  let b: Account;

  beforeAll(async () => {
    [a, b] = await Promise.all([createAccount("fields-a"), createAccount("fields-b")]);
  });

  afterAll(async () => {
    await Promise.all([a.cleanup(), b.cleanup()]);
  });

  it("POST /api/flashcards ignores client user_id and due_at", async () => {
    const front = `${marker} create-extra-keys`;
    const farFuture = "2099-01-01T00:00:00.000Z";
    const before = Date.now();

    const res = await a.http.request("/api/flashcards", {
      method: "POST",
      json: { flashcards: [{ front, back: "back", user_id: b.userId, due_at: farFuture, interval_days: 99 }] },
    });
    expect(res.status).toBe(201);
    expect(parseJson(res.body)).toEqual({ saved: 1 });

    const { data, error } = await a.db
      .from("flashcards")
      .select()
      .eq("front", front)
      .overrideTypes<Card[], { merge: false }>();
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const card = data?.[0];
    if (!card) throw new Error("created card not found");
    a.trackCards(card.id);

    expect(card.user_id).toBe(a.userId);
    expect(card.interval_days).toBe(0);
    expect(Number(card.ease_factor)).toBe(2.5);
    expect(card.repetitions).toBe(0);
    // Default due state: due now (column default), not the client's far-future date.
    const due = Date.parse(card.due_at);
    expect(due).toBeGreaterThanOrEqual(before - 60_000);
    expect(due).toBeLessThanOrEqual(Date.now() + 60_000);

    // Nothing leaked to the account named in the payload.
    const { data: leaked, error: leakError } = await b.db.from("flashcards").select("id").eq("front", front);
    expect(leakError).toBeNull();
    expect(leaked).toHaveLength(0);
  });

  it("rate ignores client due_at and intervalDays; the date is computed server-side", async () => {
    const card = await insertCard(a, "rate-client-fields");
    const before = Date.now();

    const res = await a.http.request("/api/flashcards/rate", {
      method: "POST",
      json: { id: card.id, grade: "good", due_at: "2099-01-01T00:00:00.000Z", intervalDays: 9999, interval_days: 9999 },
    });
    const after = Date.now();
    expect(res.status).toBe(200);
    expect(parseJson(res.body)).toMatchObject({ intervalDays: 1 });

    const stored = await readAs(a, card.id);
    expect(stored?.interval_days).toBe(1);
    expect(stored?.repetitions).toBe(1);
    const due = Date.parse(stored?.due_at ?? "");
    // First "good" rating of a new card is one day out, computed from the server clock.
    expect(due).toBeGreaterThanOrEqual(before + DAY_MS - 1000);
    expect(due).toBeLessThanOrEqual(after + DAY_MS + 1000);
  });

  it("CONTRACT: the owner may write due_at and interval_days directly through the Data API", async () => {
    // Documented decision (migration 20261129140000_add_flashcards_review_state.sql): the review state is writable by
    // the owner through the UPDATE policy. This test pins that contract; if a column restriction is introduced
    // later, changing or removing this test must be a deliberate decision.
    const card = await insertCard(a, "owner-writes-state");
    const dueAt = new Date(Date.now() + 30 * DAY_MS).toISOString();

    const { error } = await a.db.from("flashcards").update({ due_at: dueAt, interval_days: 30 }).eq("id", card.id);
    expect(error).toBeNull();

    const stored = await readAs(a, card.id);
    expect(Date.parse(stored?.due_at ?? "")).toBe(Date.parse(dueAt));
    expect(stored?.interval_days).toBe(30);
  });
});
