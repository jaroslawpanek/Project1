import { useFlashcardGenerator } from "@/components/hooks/useFlashcardGenerator";
import { FlashcardGeneratorView } from "@/components/FlashcardGeneratorView";

export default function FlashcardGenerator() {
  const { text, setText, proposals, status, error, savedCount, generate, updateProposal, save } =
    useFlashcardGenerator();

  return (
    <FlashcardGeneratorView
      text={text}
      proposals={proposals}
      status={status}
      error={error}
      savedCount={savedCount}
      onTextChange={setText}
      onGenerate={generate}
      onUpdateProposal={updateProposal}
      onSave={save}
    />
  );
}
