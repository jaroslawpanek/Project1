import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, type Account } from "./helpers/accounts";
import { supabaseKey, supabaseUrl } from "./helpers/env";

// DB-level isolation of public.flashcards (test-plan risk #1), straight through the Data API.
// Assertions are observable outcomes only (error code or zero affected rows, plus the owner re-reading the row);
// they deliberately do not depend on policy text.

interface Card {
  id: string;
  user_id: string;
  front: string;
  back: string;
  updated_at: string;
  due_at: string;
  interval_days: number;
  ease_factor: number | string;
  repetitions: number;
}

const marker = `[rls-test ${Date.now()}]`;
const dueCutoff = (): string => new Date(Date.now() + 60_000).toISOString();

describe("flashcards RLS isolation", () => {
  let a: Account;
  let b: Account;
  const anon = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

  beforeAll(async () => {
    [a, b] = await Promise.all([createAccount("rls-a"), createAccount("rls-b")]);
  });

  afterAll(async () => {
    await Promise.all([a.cleanup(), b.cleanup()]);
  });

  /** Insert a marked card as `owner`; tracked for cleanup. */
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

  /** Re-read a card as its owner (the source of truth for "the row is unchanged / still there"). */
  async function readAs(owner: Account, id: string): Promise<Card | null> {
    const { data, error } = await owner.db.from("flashcards").select().eq("id", id).maybeSingle<Card>();
    if (error) throw new Error(`readAs failed: ${error.message}`);
    return data;
  }

  describe("owner access", () => {
    it("owner can insert a row; user_id defaults to the caller", async () => {
      const card = await insertCard(a, "own-insert");
      expect(card.user_id).toBe(a.userId);
    });

    it("owner sees own row", async () => {
      const card = await insertCard(a, "own-select");
      const { data, error } = await a.db
        .from("flashcards")
        .select("id")
        .overrideTypes<{ id: string }[], { merge: false }>();
      expect(error).toBeNull();
      expect(data?.some((r) => r.id === card.id)).toBe(true);
    });

    it("owner can delete own row", async () => {
      const card = await insertCard(a, "own-delete");
      const { data, error } = await a.db
        .from("flashcards")
        .delete()
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(await readAs(a, card.id)).toBeNull();
    });
  });

  describe("cross-account access (B against A's row)", () => {
    let card: Card;

    beforeAll(async () => {
      card = await insertCard(a, "victim");
    });

    it("B does not see A's row in a list", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .select("id")
        .overrideTypes<{ id: string }[], { merge: false }>();
      expect(error).toBeNull();
      expect(data?.some((r) => r.id === card.id)).toBe(false);
    });

    it("B cannot look up A's row by its specific id", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .select()
        .eq("id", card.id)
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(0);
    });

    it("B cannot update A's row (zero rows affected, row unchanged for A)", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .update({ front: `${marker} hacked` })
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(0);
      expect((await readAs(a, card.id))?.front).toBe(card.front);
    });

    it("B cannot delete A's row (zero rows affected, row still exists for A)", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .delete()
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(0);
      expect(await readAs(a, card.id)).not.toBeNull();
    });

    it("B cannot insert a row with user_id = A", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .insert({ user_id: a.userId, front: `${marker} spoof`, back: "y" })
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).not.toBeNull();
      expect(data).toBeNull();
      // Nothing was created under A either.
      const { data: aRows } = await a.db
        .from("flashcards")
        .select("id")
        .eq("front", `${marker} spoof`)
        .overrideTypes<{ id: string }[], { merge: false }>();
      expect(aRows).toHaveLength(0);
    });

    it("A cannot reassign own row to B; the row stays with A", async () => {
      const { error } = await a.db.from("flashcards").update({ user_id: b.userId }).eq("id", card.id);
      expect(error).not.toBeNull();
      expect((await readAs(a, card.id))?.user_id).toBe(a.userId);
      const { data: bView } = await b.db
        .from("flashcards")
        .select()
        .eq("id", card.id)
        .overrideTypes<Card[], { merge: false }>();
      expect(bView).toHaveLength(0);
    });
  });

  describe("anonymous access", () => {
    // Observed local behavior (local Supabase auto-grants `anon`, so the deny policies decide): SELECT, UPDATE and
    // DELETE return no rows and no error; INSERT fails with 42501. Hosted Supabase does not auto-grant, so there every
    // anon operation returns 42501 (no privilege). Pinned strictly to the local outcome; a change must be deliberate.
    let card: Card;

    beforeAll(async () => {
      card = await insertCard(a, "anon-target");
    });

    it("anon SELECT returns no rows", async () => {
      const { data, error } = await anon
        .from("flashcards")
        .select("id")
        .overrideTypes<{ id: string }[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });

    it("anon SELECT by A's specific id returns no rows", async () => {
      const { data, error } = await anon
        .from("flashcards")
        .select("id")
        .eq("id", card.id)
        .overrideTypes<{ id: string }[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });

    it("anon INSERT is rejected with 42501", async () => {
      const { error } = await anon.from("flashcards").insert({ front: `${marker} anon`, back: "y" });
      expect(error?.code).toBe("42501");
    });

    it("anon INSERT with user_id = A is rejected with 42501", async () => {
      const { error } = await anon.from("flashcards").insert({ user_id: a.userId, front: `${marker} anon`, back: "y" });
      expect(error?.code).toBe("42501");
    });

    it("anon UPDATE affects no rows and A's row is unchanged", async () => {
      const { data, error } = await anon
        .from("flashcards")
        .update({ front: `${marker} anon-hacked` })
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toEqual([]);
      expect((await readAs(a, card.id))?.front).toBe(card.front);
    });

    it("anon DELETE affects no rows and A's row still exists", async () => {
      const { data, error } = await anon
        .from("flashcards")
        .delete()
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toEqual([]);
      expect(await readAs(a, card.id)).not.toBeNull();
    });
  });

  describe("input constraints", () => {
    it("blank front is rejected by CHECK", async () => {
      const { error } = await a.db.from("flashcards").insert({ front: "   ", back: "y" });
      expect(error?.code).toBe("23514");
    });

    it("front over 1000 chars is rejected", async () => {
      const { error } = await a.db.from("flashcards").insert({ front: "x".repeat(1001), back: "y" });
      expect(error?.code).toBe("23514");
    });

    it("back over 2000 chars is rejected", async () => {
      const { error } = await a.db.from("flashcards").insert({ front: `${marker} long-back`, back: "x".repeat(2001) });
      expect(error?.code).toBe("23514");
    });

    it("blank back is rejected by CHECK", async () => {
      const { error } = await a.db.from("flashcards").insert({ front: `${marker} blank-back`, back: "   " });
      expect(error?.code).toBe("23514");
    });

    it("front and back at the maximum length are accepted", async () => {
      const { data, error } = await a.db
        .from("flashcards")
        .insert({ front: "x".repeat(1000), back: "y".repeat(2000) })
        .select()
        .single<Card>();
      expect(error).toBeNull();
      if (data) a.trackCards(data.id);
      expect(data?.front).toHaveLength(1000);
    });
  });

  describe("updated_at trigger", () => {
    it("updated_at advances on update", async () => {
      const card = await insertCard(a, "trigger");
      await new Promise((resolve) => setTimeout(resolve, 50));
      const { data, error } = await a.db
        .from("flashcards")
        .update({ back: "changed" })
        .eq("id", card.id)
        .select()
        .single<Card>();
      expect(error).toBeNull();
      expect(data).not.toBeNull();
      expect(new Date(data?.updated_at ?? 0).getTime()).toBeGreaterThan(new Date(card.updated_at).getTime());
    });
  });

  describe("due_at", () => {
    // The 60 s margin absorbs clock skew between this runner and the database (due_at defaults to the DB's now()).
    const dueQuery = (client: SupabaseClient) =>
      client
        .from("flashcards")
        .select("id")
        .lte("due_at", dueCutoff())
        .overrideTypes<{ id: string }[], { merge: false }>();
    const future = (): string => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    let card: Card;

    beforeAll(async () => {
      card = await insertCard(a, "due");
    });

    it("A's due query includes own fresh row", async () => {
      const { data, error } = await dueQuery(a.db);
      expect(error).toBeNull();
      expect(data?.some((r) => r.id === card.id)).toBe(true);
    });

    it("B's due query does not include A's row", async () => {
      const { data, error } = await dueQuery(b.db);
      expect(error).toBeNull();
      expect(data?.some((r) => r.id === card.id)).toBe(false);
    });

    it("B cannot update A's due_at (zero rows, value unchanged for A)", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .update({ due_at: future() })
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(0);
      expect((await readAs(a, card.id))?.due_at).toBe(card.due_at);
    });

    it("A can update own due_at and the card leaves A's due query", async () => {
      const { data, error } = await a.db
        .from("flashcards")
        .update({ due_at: future() })
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      const due = await dueQuery(a.db);
      expect(due.error).toBeNull();
      expect(due.data?.some((r) => r.id === card.id)).toBe(false);
    });

    it("A cannot store a non-finite due_at; the stored value stays unchanged", async () => {
      const before = await readAs(a, card.id);
      const { error } = await a.db.from("flashcards").update({ due_at: "infinity" }).eq("id", card.id);
      expect(error?.code).toBe("23514");
      const after = await readAs(a, card.id);
      expect(after?.due_at).toBe(before?.due_at);
      expect(after?.due_at).not.toBe("infinity");
    });
  });

  describe("review state", () => {
    let card: Card;
    const stateOf = async (): Promise<[number | undefined, number | undefined, number | undefined]> => {
      const row = await readAs(a, card.id);
      return [row?.interval_days, row ? Number(row.ease_factor) : undefined, row?.repetitions];
    };

    beforeAll(async () => {
      card = await insertCard(a, "review-state");
    });

    it("fresh row has the default review state (0, 2.5, 0)", () => {
      expect([card.interval_days, Number(card.ease_factor), card.repetitions]).toEqual([0, 2.5, 0]);
    });

    it("B cannot update A's review state (zero rows, state unchanged)", async () => {
      const { data, error } = await b.db
        .from("flashcards")
        .update({ interval_days: 6, ease_factor: 2.36, repetitions: 2 })
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(0);
      expect(await stateOf()).toEqual([0, 2.5, 0]);
    });

    it("A can update own review state (owner-writable, documented decision)", async () => {
      const { data, error } = await a.db
        .from("flashcards")
        .update({ interval_days: 6, ease_factor: 2.36, repetitions: 2 })
        .eq("id", card.id)
        .select()
        .overrideTypes<Card[], { merge: false }>();
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(await stateOf()).toEqual([6, 2.36, 2]);
    });

    it.each([
      ["ease_factor 1.29", { ease_factor: 1.29 }],
      ["ease_factor 10.01", { ease_factor: 10.01 }],
      ["interval_days -1", { interval_days: -1 }],
      ["interval_days 36501", { interval_days: 36501 }],
      ["repetitions -1", { repetitions: -1 }],
    ])("A cannot store %s; the review state stays (6, 2.36, 2)", async (_label, patch) => {
      const { error } = await a.db.from("flashcards").update(patch).eq("id", card.id);
      expect(error?.code).toBe("23514");
      expect(await stateOf()).toEqual([6, 2.36, 2]);
    });
  });
});
