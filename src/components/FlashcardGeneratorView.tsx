import { Loader2 } from "lucide-react";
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

const linkClass =
  "rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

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
  const generating = status === "generating";
  const busy = generating || status === "saving";
  const tooLong = text.length > MAX_SOURCE_TEXT_LENGTH;
  const selectedCount = proposals.filter((p) => p.selected).length;
  const showPlaceholder = proposals.length === 0 && status !== "saved" && status !== "saving";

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
          aria-describedby="source-text-status"
          placeholder="Wklej notatki, fragment podręcznika lub artykułu…"
          className="field-sizing-fixed resize-y p-3"
        />
        <div className="flex items-center justify-between gap-4">
          {/* One fixed-height slot: the counter, the too-long message and the loading cue replace each other without moving the layout. */}
          <p
            id="source-text-status"
            aria-live={generating || tooLong ? "polite" : "off"}
            className={cn(
              "flex min-h-5 min-w-0 flex-1 items-center gap-2 text-xs",
              tooLong ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {generating ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Może potrwać do minuty…
              </>
            ) : tooLong ? (
              `${text.length} / ${MAX_SOURCE_TEXT_LENGTH} — tekst jest za długi, skróć go.`
            ) : (
              `${text.length} / ${MAX_SOURCE_TEXT_LENGTH}`
            )}
          </p>
          <Button className="shrink-0" onClick={onGenerate} disabled={busy || tooLong || text.trim().length === 0}>
            {generating ? "Generuję…" : "Generuj fiszki"}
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
            <a href="/dashboard/flashcards" className={linkClass}>
              Zobacz Moje fiszki
            </a>
            {" · "}
            <a href="/dashboard/review" className={linkClass}>
              Powtórz teraz
            </a>
          </AlertDescription>
        </Alert>
      )}

      {showPlaceholder && (
        <div
          aria-busy={generating}
          className="border-border text-muted-foreground min-h-24 space-y-3 rounded-xl border border-dashed p-4 text-sm"
        >
          {generating ? (
            <>
              <div className="bg-muted h-4 w-2/3 animate-pulse rounded" />
              <div className="bg-muted h-4 w-1/2 animate-pulse rounded" />
              <div className="bg-muted h-4 w-3/4 animate-pulse rounded" />
            </>
          ) : (
            <p>Tu pojawią się propozycje fiszek. Wklej tekst i wybierz „Generuj fiszki”.</p>
          )}
        </div>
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
