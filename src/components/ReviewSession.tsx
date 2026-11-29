import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useReviewSession } from "@/components/hooks/useReviewSession";
import type { FlashcardDto } from "@/types";

interface ReviewSessionProps {
  initialCards: FlashcardDto[];
}

/** Polish form of "fiszka" after a number: 1 fiszkę, 2-4 fiszki, 5+ fiszek (12-14 take "fiszek"). */
function cardsLabel(count: number): string {
  if (count === 1) return "fiszkę";
  const lastTwo = count % 100;
  const last = count % 10;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? "fiszki" : "fiszek";
}

export default function ReviewSession({ initialCards }: ReviewSessionProps) {
  const { current, position, total, revealed, finished, reveal, next } = useReviewSession(initialCards);
  const nextRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  // After the answer is revealed, keyboard focus moves to "Następna".
  useEffect(() => {
    if (revealed) nextRef.current?.focus();
  }, [revealed]);

  // "Następna" is replaced by "Pokaż odpowiedź", so focus would fall to <body>: move it to the new card, or to the
  // end-of-session message. Not on the first card, so the page does not steal focus on load.
  useEffect(() => {
    if (finished) doneRef.current?.focus();
    else if (position > 1) cardRef.current?.focus();
  }, [position, finished]);

  if (finished || !current) {
    return (
      <div ref={doneRef} tabIndex={-1} className="space-y-4 focus:outline-none">
        <p role="status" className="text-lg font-medium">
          Koniec sesji — przejrzano {total} {cardsLabel(total)}.
        </p>
        <p className="text-sm text-blue-100/70">
          Termin fiszek zmienia się dopiero po ocenie (ta funkcja pojawi się w kolejnym etapie), więc ponowne wejście
          rozpocznie sesję od początku.
        </p>
        <a href="/dashboard/flashcards" className="text-sm text-blue-100/80 underline">
          Moje fiszki
        </a>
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
        <Button ref={nextRef} onClick={next}>
          Następna
        </Button>
      ) : (
        <Button onClick={reveal}>Pokaż odpowiedź</Button>
      )}
    </div>
  );
}
