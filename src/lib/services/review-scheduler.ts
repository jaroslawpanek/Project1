// Pure SM-2 scheduling rule. Keep it free of runtime imports (type-only imports are erased) so that Node can import
// this file directly (type stripping) from scripts/test-scheduler.mjs; use erasable TypeScript syntax only.
import type { ReviewGrade, ReviewState } from "@/types";

const DAY_MS = 86_400_000;
const MAX_INTERVAL_DAYS = 36_500;
// Ease is computed in hundredths (integers) to avoid float drift, e.g. 25 * 2.2 = 55.00000000000001 -> ceil = 56, not 55.
const MIN_EASE = 130;
const MAX_EASE = 1000;
// Defensive bound (not part of SM-2): keeps `repetitions + 1` inside the integer column even if the stored value was
// written directly through the Data API.
const MAX_REPETITIONS = 1000;

// SM-2 answer quality (0-5) per grade.
const QUALITY: Record<ReviewGrade, number> = { again: 1, hard: 3, good: 4, easy: 5 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Computes the next state and due date for a rated card.
 * "again" resets repetitions and the interval to 1 day and leaves the ease unchanged (canonical SM-2, q < 3).
 * Other grades update the ease first (EF' = EF + 0.1 - (5-q)(0.08 + (5-q)0.02), clamped to [1.30, 10.00]), then
 * increment repetitions and pick the interval: 1st repetition 1 day, 2nd 6 days, then ceil(previous * new EF).
 */
export function scheduleReview(state: ReviewState, grade: ReviewGrade, now: Date): { state: ReviewState; dueAt: Date } {
  const prevEase = Math.round(state.easeFactor * 100);
  let ease = prevEase;
  let repetitions = 0;
  let intervalDays = 1;

  if (grade !== "again") {
    const miss = 5 - QUALITY[grade];
    ease = clamp(prevEase + 10 - miss * (8 + miss * 2), MIN_EASE, MAX_EASE);
    repetitions = Math.min(state.repetitions + 1, MAX_REPETITIONS);
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 6;
    else intervalDays = Math.min(Math.floor((state.intervalDays * ease + 99) / 100), MAX_INTERVAL_DAYS);
  }

  return {
    state: { intervalDays, easeFactor: ease / 100, repetitions },
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS),
  };
}
