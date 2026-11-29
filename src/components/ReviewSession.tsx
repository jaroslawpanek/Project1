import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useReviewSession } from "@/components/hooks/useReviewSession";
import type { FlashcardDto } from "@/types";

interface ReviewSessionProps {
  initialCards: FlashcardDto[];
}

export default function ReviewSession({ initialCards }: ReviewSessionProps) {
  const { current, position, total, revealed, finished, reveal, next } = useReviewSession(initialCards);
  const nextRef = useRef<HTMLButtonElement>(null);

  // After the answer is revealed, keyboard focus moves to "Następna".
  useEffect(() => {
    if (revealed) nextRef.current?.focus();
  }, [revealed]);

  if (finished || !current) {
    return (
      <div className="space-y-4">
        <p role="status" className="text-lg font-medium">
          Koniec sesji — przejrzano {total} fiszek.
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

      <div data-review-card-id={current.id} className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-6">
        <p className="text-lg font-medium">{current.front}</p>
        {revealed && <p className="border-t border-white/10 pt-4 text-blue-100">{current.back}</p>}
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
