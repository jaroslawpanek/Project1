import type { APIRoute } from "astro";
import { z } from "zod";
import { reportError, routeContext } from "@/lib/report-error";
import { createClient } from "@/lib/supabase";
import { scheduleReview } from "@/lib/services/review-scheduler";
import { REVIEW_GRADES } from "@/types";
import type { ApiErrorDto, RateFlashcardResponseDto } from "@/types";

export const prerender = false;

const rateBodySchema = z.object({
  id: z.uuid("Nieprawidłowy identyfikator fiszki."),
  grade: z.enum(REVIEW_GRADES, "Nieprawidłowa ocena."),
});

// The Supabase client is untyped, so the scheduling columns are narrowed at runtime.
// ease_factor is numeric(4,2) and may arrive as a number or a numeric string; an empty string, null and other
// coercible garbage are rejected instead of becoming 0 or NaN.
const scheduleRowSchema = z.object({
  due_at: z.string().refine((value) => Number.isFinite(Date.parse(value))),
  interval_days: z.number().int().min(0),
  ease_factor: z
    .union([z.number(), z.string().min(1)])
    .transform(Number)
    // z.number() already rejects NaN and Infinity in zod 4.
    .pipe(z.number()),
  repetitions: z.number().int().min(0),
});

const json = (data: RateFlashcardResponseDto | ApiErrorDto, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

export const POST: APIRoute = async (context) => {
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

  const parsed = rateBodySchema.safeParse(await context.request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." }, 400);
  }
  const { id, grade } = parsed.data;
  const log = { ...routeContext(context, "POST /api/flashcards/rate"), entityId: id };

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return json({ error: "Baza danych nie jest skonfigurowana." }, 500);
  }

  // RLS restricts the read to the caller's rows, so a foreign or missing id both yield no row.
  const { data, error: readError } = await supabase
    .from("flashcards")
    .select("id, due_at, interval_days, ease_factor, repetitions")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    reportError("rate.read_failed", readError, log);
    return json({ error: "Nie udało się zapisać oceny. Spróbuj ponownie." }, 500);
  }
  if (!data) {
    return json({ error: "Nie znaleziono fiszki." }, 404);
  }

  const row = scheduleRowSchema.safeParse(data);
  if (!row.success) {
    // Field paths only: the offending values come from the user's card and must not be logged.
    reportError("rate.row_invalid", row.error.issues.map((issue) => issue.path.join(".")).join(","), log);
    return json({ error: "Nie udało się zapisać oceny. Spróbuj ponownie." }, 500);
  }

  // One timestamp per request for both the due check and the scheduling.
  const now = new Date();
  if (new Date(row.data.due_at).getTime() > now.getTime()) {
    return json({ error: "Ta fiszka nie jest jeszcze do powtórki." }, 409);
  }

  const result = scheduleReview(
    {
      intervalDays: row.data.interval_days,
      easeFactor: row.data.ease_factor,
      repetitions: row.data.repetitions,
    },
    grade,
    now,
  );

  // Conditional write: the read due_at is passed through unchanged, so a concurrent rating (which moves due_at)
  // matches no row and the card cannot be rated twice.
  const { data: updated, error: updateError } = await supabase
    .from("flashcards")
    .update({
      due_at: result.dueAt.toISOString(),
      interval_days: result.state.intervalDays,
      ease_factor: result.state.easeFactor,
      repetitions: result.state.repetitions,
    })
    .eq("id", id)
    .eq("due_at", row.data.due_at)
    .select("id");
  if (updateError) {
    reportError("rate.update_failed", updateError, log);
    return json({ error: "Nie udało się zapisać oceny. Spróbuj ponownie." }, 500);
  }
  if (updated.length === 0) {
    return json({ error: "Fiszka została już oceniona." }, 409);
  }

  return json({ dueAt: result.dueAt.toISOString(), intervalDays: result.state.intervalDays });
};
