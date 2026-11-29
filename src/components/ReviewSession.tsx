import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useReviewSession } from "@/components/hooks/useReviewSession";
import type { FlashcardDto, ReviewGrade } from "@/types";

interface ReviewSessionProps {
  initialCards: FlashcardDto[];
}

/** Grade buttons in display order, from hardest to easiest. */
const GRADE_BUTTONS: { grade: ReviewGrade; label: string }[] = [
  { grade: "again", label: "Nie pamiętam" },
  { grade: "hard", label: "Trudne" },
  { grade: "good", label: "Dobre" },
  { grade: "easy", label: "Łatwe" },
];

/** Polish form of "fiszka" after a number: 1 fiszkę, 2-4 fiszki, 5+ fiszek (12-14 take "fiszek"). */
function cardsLabel(count: number): string {
  if (count === 1) return "fiszkę";
  const lastTwo = count % 100;
  const last = count % 10;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? "fiszki" : "fiszek";
}

export default function ReviewSession({ initialCards }: ReviewSessionProps) {
  const { current, position, total, rated, revealed, finished, saving, error, reveal, rate } =
    useReviewSession(initialCards);
  const firstGradeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  // After the answer is revealed, keyboard focus moves to the first grade button.
  useEffect(() => {
    if (revealed) firstGradeRef.current?.focus();
  }, [revealed]);

  // While saving, the grade buttons are disabled and a browser may drop their focus. After a failed save they are
  // enabled again, so focus returns to the first one (the error itself is announced by its role="alert").
  useEffect(() => {
    if (error) firstGradeRef.current?.focus();
  }, [error]);

  // The grade buttons are replaced by "Pokaż odpowiedź", so focus would fall to <body>: move it to the new card, or to the
  // end-of-session message. Not on the first card, so the page does not steal focus on load.
  useEffect(() => {
    if (finished) doneRef.current?.focus();
    else if (position > 1) cardRef.current?.focus();
  }, [position, finished]);

  if (finished || !current) {
    return (
      <div ref={doneRef} tabIndex={-1} className="space-y-4 focus:outline-none">
        <p role="status" className="text-lg font-medium">
          Koniec sesji — oceniono {rated} {cardsLabel(rated)}.
        </p>
        {rated < total && (
          <p className="text-sm text-blue-100/70">Pozostałe fiszki zostały usunięte lub ocenione w innym miejscu.</p>
        )}
        <p className="text-sm text-blue-100/70">Ocenione fiszki wrócą w wyznaczonym terminie.</p>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <a href="/dashboard/flashcards" className="text-blue-100/80 underline">
            Moje fiszki
          </a>
          <a href="/dashboard/review" className="text-blue-100/80 underline">
            Sprawdź najbliższą powtórkę
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p aria-live="polite" className="text-sm text-blue-100/70">
        Fiszka {position} z {total}
      </p>

      <div
        ref={cardRef}
        tabIndex={-1}
        data-review-card-id={current.id}
        className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      >
        <p className="text-lg font-medium">{current.front}</p>
        {/* The live region stays mounted so the answer inserted into it is announced. */}
        <div aria-live="polite">
          {revealed && <p className="border-t border-white/10 pt-4 text-blue-100">{current.back}</p>}
        </div>
      </div>

      {revealed ? (
        <div className="space-y-3">
          {error && (
            <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">
              {error}
            </p>
          )}
          <div role="group" aria-label="Oceń swoją odpowiedź" className="flex flex-wrap gap-2">
            {GRADE_BUTTONS.map(({ grade, label }, i) => (
              <Button
                key={grade}
                ref={i === 0 ? firstGradeRef : undefined}
                variant={grade === "good" ? "default" : "glass"}
                disabled={saving}
                onClick={() => {
                  void rate(grade);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <Button onClick={reveal}>Pokaż odpowiedź</Button>
      )}
    </div>
  );
}
