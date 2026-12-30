/** Maximum length of source text accepted for flashcard generation (PRD NFR). */
export const MAX_SOURCE_TEXT_LENGTH = 5000;

/** Card text limits; the same bounds as the CHECK constraints of public.flashcards. */
export const MAX_FRONT_LENGTH = 1000;
export const MAX_BACK_LENGTH = 2000;

/** A single flashcard proposal returned by the generator (not yet saved). */
export interface FlashcardProposalDto {
  front: string;
  back: string;
}

export interface GenerateFlashcardsResponseDto {
  proposals: FlashcardProposalDto[];
}

/** A saved flashcard as shown in the "Moje fiszki" list. */
export interface FlashcardDto extends FlashcardProposalDto {
  id: string;
}

/** Maximum number of flashcards accepted by a single DELETE /api/flashcards request. */
export const MAX_DELETE_IDS = 50;

export interface SaveFlashcardsResponseDto {
  saved: number;
}

export interface DeleteFlashcardsResponseDto {
  deleted: number;
}

/** Rating buttons of a review session, from hardest to easiest. */
export const REVIEW_GRADES = ["again", "hard", "good", "easy"] as const;
export type ReviewGrade = (typeof REVIEW_GRADES)[number];

/** SM-2 scheduling state of a flashcard. */
export interface ReviewState {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
}

export interface RateFlashcardResponseDto {
  /** ISO timestamp of the next review. */
  dueAt: string;
  intervalDays: number;
}

export interface ApiErrorDto {
  error: string;
}
