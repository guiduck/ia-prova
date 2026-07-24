import { getStudyGenerationErrorMessage } from "@/study/generation-errors";

export function GenerationErrorNotice({ code, aiLogId }: { code?: string; aiLogId?: string }) {
  const message = getStudyGenerationErrorMessage(code);

  if (!message) {
    return null;
  }

  return (
    <div className="generation-error-notice" role="alert">
      <strong>Geracao nao concluida</strong>
      <span>{message}</span>
      {aiLogId && <small>Log: {aiLogId}</small>}
    </div>
  );
}
