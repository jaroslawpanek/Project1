import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import type { ProposalItem, useFlashcardGenerator } from "@/components/hooks/useFlashcardGenerator";
import { cn } from "@/lib/utils";
import { MAX_SOURCE_TEXT_LENGTH } from "@/types";

type GeneratorState = ReturnType<typeof useFlashcardGenerator>;

export interface FlashcardGeneratorViewProps {
  text: string;
  proposals: ProposalItem[];
  status: GeneratorState["status"];
  error: string | null;
  savedCount: number;
  onTextChange: (value: string) => void;
  onGenerate: () => void;
  onUpdateProposal: GeneratorState["updateProposal"];
  onSave: () => void;
}

export function FlashcardGeneratorView({
  text,
  proposals,
  status,
  error,
  savedCount,
  onTextChange,
  onGenerate,
  onUpdateProposal,
  onSave,
}: FlashcardGeneratorViewProps) {
  const busy = status === "generating" || status === "saving";
  const tooLong = text.length > MAX_SOURCE_TEXT_LENGTH;
  const selectedCount = proposals.filter((p) => p.selected).length;

  return (
    <div className="space-y-6 text-left">
      <div className="space-y-2">
        <label htmlFor="source-text" className="text-sm font-medium">
          Tekst źródłowy
        </label>
        <Textarea
          id="source-text"
          value={text}
          onChange={(e) => {
            onTextChange(e.target.value);
          }}
          rows={8}
          disabled={busy}
          aria-invalid={tooLong}
          placeholder="Wklej notatki, fragment podręcznika lub artykułu…"
          className="field-sizing-fixed resize-y p-3"
        />
        <div className="flex items-center justify-between gap-4">
          <span className={cn("text-xs", tooLong ? "text-destructive" : "text-muted-foreground")}>
            {text.length} / {MAX_SOURCE_TEXT_LENGTH}
          </span>
          <Button onClick={onGenerate} disabled={busy || tooLong || text.trim().length === 0}>
            {status === "generating" ? "Generuję… (może potrwać do minuty)" : "Generuj fiszki"}
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" role="alert" className="border-destructive/40">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {status === "saved" && (
        <Alert role="status" className="border-success/40 text-success">
          <AlertDescription className="text-success block">
            Zapisano fiszek: {savedCount}.{" "}
            <a href="/dashboard/flashcards" className="underline">
              Zobacz Moje fiszki
            </a>
            {" · "}
            <a href="/dashboard/review" className="underline">
              Powtórz teraz
            </a>
          </AlertDescription>
        </Alert>
      )}

      {proposals.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Propozycje ({proposals.length})</h2>
          <ul className="space-y-3">
            {proposals.map((p) => (
              <li
                key={p.id}
                className={cn("border-border bg-card/50 space-y-2 rounded-xl border p-3", !p.selected && "opacity-50")}
              >
                <label className="text-muted-foreground flex items-center gap-2 text-xs">
                  <Checkbox
                    checked={p.selected}
                    disabled={busy}
                    onCheckedChange={(checked) => {
                      onUpdateProposal(p.id, { selected: checked === true });
                    }}
                  />
                  Zapisz tę fiszkę
                </label>
                <Textarea
                  aria-label="Przód fiszki"
                  value={p.front}
                  rows={2}
                  disabled={busy}
                  onChange={(e) => {
                    onUpdateProposal(p.id, { front: e.target.value });
                  }}
                />
                <Textarea
                  aria-label="Tył fiszki"
                  value={p.back}
                  rows={2}
                  disabled={busy}
                  onChange={(e) => {
                    onUpdateProposal(p.id, { back: e.target.value });
                  }}
                />
              </li>
            ))}
          </ul>
          <Button onClick={onSave} disabled={busy || selectedCount === 0}>
            {status === "saving" ? "Zapisuję…" : `Zapisz do bazy (${selectedCount})`}
          </Button>
        </div>
      )}
    </div>
  );
}
