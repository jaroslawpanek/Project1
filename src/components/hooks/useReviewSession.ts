import { useCallback, useState } from "react";
import { readError } from "@/lib/read-error";
import type { FlashcardDto, ReviewGrade } from "@/types";

/**
 * Review session state. Position is kept in memory; ratings are persisted through the API.
 * The input list is not refetched, so cards that are removed or rated elsewhere stay in this session until it ends.
 */
export function useReviewSession(cards: FlashcardDto[]) {
  const [index, setIndex] = useState(0);
  // Ratings actually saved by this session (cards that returned 404/409 advance the session but are not counted).
  const [rated, setRated] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = cards.length;
  const finished = index >= total;
  const current = finished ? null : cards[index];

  const reveal = useCallback(() => {
    setRevealed(true);
  }, []);

  const rate = useCallback(
    async (grade: ReviewGrade) => {
      // Rating is only allowed once the answer has been shown, and not while a previous save is in flight.
      if (!current || !revealed || saving) return;
      setSaving(true);
      setError(null);
      try {
        const res = await fetch("/api/flashcards/rate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: current.id, grade }),
        });
        // 404 (card deleted) and 409 (not due or already rated elsewhere) mean there is nothing left to save
        // for this card, so the session moves on.
        if (!res.ok && res.status !== 404 && res.status !== 409) {
          setError(await readError(res, "Nie udało się zapisać oceny. Spróbuj ponownie."));
          setSaving(false);
          return;
        }
        if (res.ok) setRated((n) => n + 1);
        setRevealed(false);
        setIndex((i) => i + 1);
        setSaving(false);
      } catch {
        setError("Brak połączenia z serwerem. Spróbuj ponownie.");
        setSaving(false);
      }
    },
    [current, revealed, saving],
  );

  return {
    current,
    position: finished ? total : index + 1,
    total,
    rated,
    revealed,
    finished,
    saving,
    error,
    reveal,
    rate,
  };
}
