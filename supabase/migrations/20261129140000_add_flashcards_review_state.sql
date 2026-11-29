-- Migration: add_flashcards_review_state
-- Purpose : rate-and-reschedule-cards: every flashcard gets an SM-2 review state (interval, ease factor, repetitions)
--           so a rating can compute the next due date.
-- Affects : public.flashcards (new columns interval_days, ease_factor, repetitions with named CHECK constraints);
--           no policy change, no index change.
-- Notes   : existing rows start as "new" cards (defaults 0 / 2.5 / 0), so the first rating treats them like a fresh card.
--           The upper bounds (36500 days, ease 10) only guard against absurd values and are not part of SM-2.
--           The state is writable by the owner through the existing UPDATE policy (documented decision).
--           No new RLS policy and no new GRANT: this migration only ALTERs an existing table, and the table-level
--           grant from 20261123180000_grant_flashcards_privileges.sql already covers the new columns.
--           Backwards compatible: an INSERT without the new columns gets the defaults and SELECTs with an explicit
--           column list are unchanged (a Worker rollback does not undo migrations).

alter table public.flashcards
  add column interval_days integer not null default 0
    constraint flashcards_interval_days_range check (interval_days between 0 and 36500),
  add column ease_factor numeric(4,2) not null default 2.5
    constraint flashcards_ease_factor_range check (ease_factor between 1.3 and 10),
  add column repetitions integer not null default 0
    constraint flashcards_repetitions_nonneg check (repetitions >= 0);

comment on column public.flashcards.interval_days is 'SM-2: current review interval in days (0 for a new card).';
comment on column public.flashcards.ease_factor is 'SM-2: ease factor, 1.30 to 10.00 (default 2.50).';
comment on column public.flashcards.repetitions is 'SM-2: consecutive successful reviews (reset to 0 by "again").';
