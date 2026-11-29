-- Migration: flashcards_due_at_finite
-- Purpose : review-due-cards review finding F3: due_at is writable by the owner through the UPDATE policy, and
--           timestamptz accepts 'infinity'. A non-finite due date cannot be formatted or scheduled by any consumer
--           (the review page threw on it), so the database rejects it.
-- Affects : public.flashcards (new CHECK constraint flashcards_due_at_finite); no policy or privilege change.
-- Notes   : existing rows are finite (default now()), so the constraint validates. Owners can still reschedule
--           their own cards to any finite time. Backwards compatible with the current Worker.

alter table public.flashcards
  add constraint flashcards_due_at_finite
  check (due_at > '-infinity'::timestamptz and due_at < 'infinity'::timestamptz);
