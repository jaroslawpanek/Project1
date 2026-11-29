import { useCallback, useState } from "react";
import type { FlashcardDto } from "@/types";

/** In-memory review session state; nothing is persisted and the input list is not refetched. */
export function useReviewSession(cards: FlashcardDto[]) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const total = cards.length;
  const finished = index >= total;
  const current = finished ? null : cards[index];

  const reveal = useCallback(() => {
    setRevealed(true);
  }, []);

  const next = useCallback(() => {
    // Moving on is only allowed once the answer has been shown.
    if (!revealed) return;
    setRevealed(false);
    setIndex((i) => i + 1);
  }, [revealed]);

  return {
    current,
    position: finished ? total : index + 1,
    total,
    revealed,
    finished,
    reveal,
    next,
  };
}
