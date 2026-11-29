// Unit check for the SM-2 scheduling rule (src/lib/services/review-scheduler.ts). No dependencies, no database:
//   node scripts/test-scheduler.mjs
// Node imports the .ts file directly (type stripping), so the scheduler must stay free of runtime imports.
import { scheduleReview } from "../src/lib/services/review-scheduler.ts";

const now = new Date("2026-11-29T12:00:00.000Z");
const DAY_MS = 86_400_000;

let failed = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` (${extra})` : ""}`);
  if (!ok) failed++;
};

const fresh = { intervalDays: 0, easeFactor: 2.5, repetitions: 0 };
const st = (repetitions, intervalDays, easeFactor) => ({ intervalDays, easeFactor, repetitions });

// [name, input state, grade, expected state]
const cases = [
  ["new card + good -> 1 repetition, 1 day, 2.50", fresh, "good", st(1, 1, 2.5)],
  ["second good -> 6 days", st(1, 1, 2.5), "good", st(2, 6, 2.5)],
  ["third good -> 15 days", st(2, 6, 2.5), "good", st(3, 15, 2.5)],
  ["easy from (2, 6, 2.50) -> (3, 16, 2.60)", st(2, 6, 2.5), "easy", st(3, 16, 2.6)],
  ["hard from (2, 6, 2.50) -> (3, 15, 2.36)", st(2, 6, 2.5), "hard", st(3, 15, 2.36)],
  ["again from (3, 15, 2.50) -> (0, 1, 2.50), ease unchanged", st(3, 15, 2.5), "again", st(0, 1, 2.5)],
  ["hard at 1.40 -> ease floor 1.30", st(2, 6, 1.4), "hard", st(3, 8, 1.3)],
  ["easy at 9.95 -> ease ceiling 10.00", st(2, 6, 9.95), "easy", st(3, 60, 10)],
  ["interval 36000 x 2.50 -> capped at 36500", st(5, 36000, 2.5), "good", st(6, 36500, 2.5)],
  ["10 x 1.30 -> 13 (exact multiple)", st(2, 10, 1.3), "good", st(3, 13, 1.3)],
  // Float math gives 25 * 2.2 = 55.00000000000001, so a float ceil would return 56; integer math returns 55.
  ["25 x 2.20 -> 55 (no float drift)", st(2, 25, 2.2), "good", st(3, 55, 2.2)],
  ["50 x 2.20 -> 110 (no float drift)", st(2, 50, 2.2), "good", st(3, 110, 2.2)],
  // A stored value written directly through the Data API must not overflow the integer column on the next rating.
  ["repetitions 2147483647 -> clamped to 1000", st(2147483647, 100, 2.5), "good", st(1000, 250, 2.5)],
];

for (const [name, input, grade, expected] of cases) {
  const { state } = scheduleReview(input, grade, now);
  const ok =
    state.repetitions === expected.repetitions &&
    state.intervalDays === expected.intervalDays &&
    state.easeFactor === expected.easeFactor;
  check(name, ok, ok ? "" : `got ${JSON.stringify(state)}, expected ${JSON.stringify(expected)}`);
}

// dueAt = now + interval days, exactly.
for (const [grade, input] of [
  ["good", fresh],
  ["good", st(2, 6, 2.5)],
  ["again", st(3, 15, 2.5)],
]) {
  const { state, dueAt } = scheduleReview(input, grade, now);
  check(
    `dueAt = now + ${state.intervalDays} day(s) for ${grade}`,
    dueAt.getTime() === now.getTime() + state.intervalDays * DAY_MS,
    dueAt.toISOString(),
  );
}

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll scheduler checks passed");
process.exit(failed ? 1 : 0);
