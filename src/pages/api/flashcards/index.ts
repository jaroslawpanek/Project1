import type { APIRoute } from "astro";
import { z } from "zod";
import { reportError, routeContext } from "@/lib/report-error";
import { createClient } from "@/lib/supabase";
import { MAX_BACK_LENGTH, MAX_DELETE_IDS, MAX_FRONT_LENGTH } from "@/types";
import type { ApiErrorDto, DeleteFlashcardsResponseDto, FlashcardDto, SaveFlashcardsResponseDto } from "@/types";

export const prerender = false;

const cardSchema = z.object({
  front: z
    .string()
    .trim()
    .min(1, "Przód fiszki nie może być pusty.")
    .max(MAX_FRONT_LENGTH, `Przód: maks. ${MAX_FRONT_LENGTH} znaków.`),
  back: z
    .string()
    .trim()
    .min(1, "Tył fiszki nie może być pusty.")
    .max(MAX_BACK_LENGTH, `Tył: maks. ${MAX_BACK_LENGTH} znaków.`),
});

const saveBodySchema = z.object({
  flashcards: z.array(cardSchema).min(1, "Zaznacz co najmniej jedną fiszkę.").max(50),
});

const updateBodySchema = cardSchema.extend({ id: z.uuid("Nieprawidłowy identyfikator fiszki.") });

const deleteBodySchema = z.object({
  ids: z
    .array(z.uuid("Nieprawidłowy identyfikator fiszki."))
    .min(1, "Wskaż co najmniej jedną fiszkę.")
    .max(MAX_DELETE_IDS, "Zbyt wiele fiszek naraz."),
});

const json = (
  data: SaveFlashcardsResponseDto | DeleteFlashcardsResponseDto | FlashcardDto | ApiErrorDto,
  status = 200,
) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) {
    return json({ error: "Musisz być zalogowany." }, 401);
  }

  const parsed = saveBodySchema.safeParse(await context.request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." }, 400);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return json({ error: "Baza danych nie jest skonfigurowana." }, 500);
  }

  // user_id is filled by the column default (auth.uid()); RLS enforces ownership.
  const { error } = await supabase.from("flashcards").insert(parsed.data.flashcards);
  if (error) {
    reportError("flashcards.save_failed", error, {
      ...routeContext(context, "POST /api/flashcards"),
      count: parsed.data.flashcards.length,
    });
    return json({ error: "Nie udało się zapisać fiszek. Spróbuj ponownie." }, 500);
  }

  return json({ saved: parsed.data.flashcards.length }, 201);
};

export const PATCH: APIRoute = async (context) => {
  if (!context.locals.user) {
    return json({ error: "Musisz być zalogowany." }, 401);
  }

  // Same request checks as DELETE, after auth so anonymous requests keep getting 401.
  const origin = context.request.headers.get("Origin");
  if (origin && origin !== context.url.origin) {
    return json({ error: "Niedozwolone źródło żądania." }, 403);
  }
  if (!context.request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Nieprawidłowy typ zawartości żądania." }, 400);
  }

  const parsed = updateBodySchema.safeParse(await context.request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." }, 400);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return json({ error: "Baza danych nie jest skonfigurowana." }, 500);
  }

  // Only the text changes; the review schedule is kept. RLS restricts the update to the caller's rows.
  const { id, front, back } = parsed.data;
  const { data, error } = await supabase.from("flashcards").update({ front, back }).eq("id", id).select("id");
  if (error) {
    reportError("flashcards.update_failed", error, routeContext(context, "PATCH /api/flashcards"));
    return json({ error: "Nie udało się zapisać zmian. Spróbuj ponownie." }, 500);
  }

  // A foreign card and an unknown id look the same.
  if (data.length === 0) {
    return json({ error: "Nie znaleziono fiszki." }, 404);
  }

  return json({ id, front, back });
};

export const DELETE: APIRoute = async (context) => {
  if (!context.locals.user) {
    return json({ error: "Musisz być zalogowany." }, 401);
  }

  // Checked after auth so anonymous requests keep getting 401.
  const origin = context.request.headers.get("Origin");
  if (origin && origin !== context.url.origin) {
    return json({ error: "Niedozwolone źródło żądania." }, 403);
  }
  if (!context.request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Nieprawidłowy typ zawartości żądania." }, 400);
  }

  const parsed = deleteBodySchema.safeParse(await context.request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." }, 400);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return json({ error: "Baza danych nie jest skonfigurowana." }, 500);
  }

  // RLS restricts the delete to the caller's rows; select() returns the rows actually removed.
  const ids = [...new Set(parsed.data.ids)];
  const { data, error } = await supabase.from("flashcards").delete().in("id", ids).select("id");
  if (error) {
    reportError("flashcards.delete_failed", error, {
      ...routeContext(context, "DELETE /api/flashcards"),
      count: ids.length,
    });
    return json({ error: "Nie udało się usunąć fiszek. Spróbuj ponownie." }, 500);
  }

  if (data.length === 0) {
    return json({ error: "Nie znaleziono fiszki." }, 404);
  }

  return json({ deleted: data.length });
};
