-- Migration: add_flashcards_due_at
-- Purpose : review-due-cards: every flashcard gets a review due date so a session can pick the cards that are due.
-- Affects : public.flashcards (new column due_at, new index); no policy change.
-- Notes   : existing rows get the migration time, new rows the insert time (default now()), so all cards are due
--           immediately (roadmap decision of 2026-11-25).
--           No new RLS policy and no new GRANT: the table-level grant from
--           20261123180000_grant_flashcards_privileges.sql already covers the new column.
--           Backwards compatible: an INSERT without due_at gets the default and SELECTs with an explicit
--           column list are unchanged (a Worker rollback does not undo migrations).

alter table public.flashcards
  add column due_at timestamptz not null default now();

comment on column public.flashcards.due_at is 'When the card is due for review; due when due_at <= now().';

-- "Due cards" query: filter by owner, order by due date.
create index flashcards_user_id_due_at_idx
  on public.flashcards (user_id, due_at);
