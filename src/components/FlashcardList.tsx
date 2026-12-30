import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_SELECTED, useFlashcardList } from "@/components/hooks/useFlashcardList";
import { cn } from "@/lib/utils";
import { MAX_BACK_LENGTH, MAX_FRONT_LENGTH } from "@/types";
import type { FlashcardDto } from "@/types";

interface FlashcardListProps {
  initialCards: FlashcardDto[];
  /** True when the server-side query failed; the page shows its own alert, so the empty state is hidden. */
  loadFailed?: boolean;
}

/** Shortens a card's front so it can be used inside an accessible name. */
function label(front: string): string {
  const text = front.trim().replace(/\s+/g, " ");
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

export default function FlashcardList({ initialCards, loadFailed = false }: FlashcardListProps) {
  const {
    cards,
    selectedIds,
    confirming,
    busy,
    error,
    toggleSelected,
    requestConfirm,
    cancelConfirm,
    confirmDelete,
    draft,
    startEdit,
    changeDraft,
    cancelEdit,
    saveEdit,
  } = useFlashcardList(initialCards);
  const frontRef = useRef<HTMLTextAreaElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const editedId = useRef<string | null>(null);
  const draftId = draft?.id ?? null;

  // Focus moves into the form when it opens and back to the card's "Edytuj" button when it closes.
  useEffect(() => {
    if (draftId) frontRef.current?.focus();
    else if (editedId.current) editButtons.current.get(editedId.current)?.focus();
    editedId.current = draftId;
  }, [draftId]);

  const cancelRef = useRef<HTMLButtonElement>(null);

  // Only one confirmation is open at a time, so a single ref serves both the bulk and the per-card "Nie" button.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  const selectedCount = selectedIds.length;
  // While a card is being edited, actions that would drop the unsaved text are locked until "Zapisz" or "Anuluj".
  const locked = busy || draft !== null;

  return (
    <div className="space-y-4">
      {error && !draft && (
        <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </p>
      )}

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {confirming?.kind === "bulk" ? (
            <div
              role="group"
              aria-label="Potwierdzenie usunięcia zaznaczonych fiszek"
              className="flex items-center gap-2"
            >
              <span className="text-sm text-blue-100">Usunąć zaznaczone fiszki ({selectedCount})?</span>
              <Button variant="destructive" size="sm" onClick={confirmDelete} disabled={busy}>
                Tak
              </Button>
              <Button ref={cancelRef} variant="glass" size="sm" onClick={cancelConfirm} disabled={busy}>
                Nie
              </Button>
            </div>
          ) : (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                requestConfirm({ kind: "bulk" });
              }}
              disabled={locked}
            >
              Usuń zaznaczone ({selectedCount})
            </Button>
          )}
          {selectedCount >= MAX_SELECTED && (
            <span className="text-sm text-blue-100/70">Możesz zaznaczyć maksymalnie {MAX_SELECTED} fiszek naraz.</span>
          )}
        </div>
      )}

      {cards.length === 0 ? (
        !loadFailed && (
          <p className="text-blue-100/70">Nie masz jeszcze fiszek. Wygeneruj pierwsze z wklejonego tekstu.</p>
        )
      ) : (
        <ul className="space-y-3">
          {cards.map((card) => {
            const selected = selectedIds.includes(card.id);
            const confirmingThis = confirming?.kind === "single" && confirming.id === card.id;
            const name = label(card.front);
            return (
              <li
                key={card.id}
                data-flashcard-id={card.id}
                className={cn(
                  "flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4",
                  selected && "border-white/30 bg-white/10",
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`Zaznacz fiszkę: ${name}`}
                  className="mt-1"
                  checked={selected}
                  disabled={busy}
                  onChange={() => {
                    toggleSelected(card.id);
                  }}
                />
                {draft?.id === card.id ? (
                  <form
                    aria-label={`Edycja fiszki: ${name}`}
                    className="min-w-0 flex-1 space-y-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveEdit();
                    }}
                  >
                    <label className="block space-y-1 text-sm">
                      <span>Przód</span>
                      <Textarea
                        ref={frontRef}
                        value={draft.front}
                        maxLength={MAX_FRONT_LENGTH}
                        disabled={busy}
                        onChange={(event) => {
                          changeDraft("front", event.target.value);
                        }}
                      />
                    </label>
                    <label className="block space-y-1 text-sm">
                      <span>Tył</span>
                      <Textarea
                        value={draft.back}
                        maxLength={MAX_BACK_LENGTH}
                        disabled={busy}
                        onChange={(event) => {
                          changeDraft("back", event.target.value);
                        }}
                      />
                    </label>
                    {error && (
                      <p role="alert" className="text-destructive text-sm">
                        {error}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <Button type="submit" size="sm" disabled={busy || !draft.front.trim() || !draft.back.trim()}>
                        Zapisz
                      </Button>
                      <Button type="button" variant="glass" size="sm" onClick={cancelEdit} disabled={busy}>
                        Anuluj
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{card.front}</p>
                    <p className="mt-2 text-sm text-blue-100/70">{card.back}</p>
                  </div>
                )}
                <div className="flex shrink-0 items-center gap-2">
                  {draft?.id !== card.id && !confirmingThis && (
                    <Button
                      ref={(node) => {
                        if (node) editButtons.current.set(card.id, node);
                        else editButtons.current.delete(card.id);
                      }}
                      variant="ghost"
                      size="sm"
                      aria-label={`Edytuj fiszkę: ${name}`}
                      onClick={() => {
                        startEdit(card);
                      }}
                      disabled={locked}
                    >
                      Edytuj
                    </Button>
                  )}
                  {confirmingThis ? (
                    <div
                      role="group"
                      aria-label={`Potwierdzenie usunięcia fiszki: ${name}`}
                      className="flex items-center gap-2"
                    >
                      <span className="text-sm text-blue-100">Na pewno?</span>
                      <Button
                        variant="destructive"
                        size="sm"
                        aria-label={`Potwierdź usunięcie fiszki: ${name}`}
                        onClick={confirmDelete}
                        disabled={busy}
                      >
                        Tak
                      </Button>
                      <Button
                        ref={cancelRef}
                        variant="glass"
                        size="sm"
                        aria-label={`Anuluj usunięcie fiszki: ${name}`}
                        onClick={cancelConfirm}
                        disabled={busy}
                      >
                        Nie
                      </Button>
                    </div>
                  ) : draft?.id === card.id ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Usuń fiszkę: ${name}`}
                      onClick={() => {
                        requestConfirm({ kind: "single", id: card.id });
                      }}
                      disabled={locked}
                    >
                      Usuń
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
