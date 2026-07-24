export type StudyGenerationErrorCode =
  | "provider_permission"
  | "provider_authentication"
  | "provider_quota"
  | "provider_validation"
  | "provider_configuration"
  | "approved_context_required"
  | "plan_input"
  | "generation_failed";

export type StudyGenerationFailure = {
  code: StudyGenerationErrorCode;
  message: string;
  aiLogId?: string;
};

const messages: Record<StudyGenerationErrorCode, string> = {
  provider_permission: "A chave da OpenAI existe, mas nao possui permissao para este modelo ou operacao. Revise o projeto, a chave e o modelo configurado.",
  provider_authentication: "A OpenAI recusou a autenticacao. Revise OPENAI_API_KEY e o projeto ao qual a chave pertence.",
  provider_quota: "A OpenAI recusou a geracao por limite de uso ou cota. Aguarde ou revise os limites do projeto.",
  provider_validation: "O modelo respondeu, mas o JSON nao passou no contrato do laboratorio. O log da geracao foi preservado para diagnostico.",
  provider_configuration: "O provedor real ainda nao esta completamente configurado no servidor.",
  approved_context_required: "Nao ha questoes aprovadas suficientes nesse recorte. Escolha outro concurso, banca ou materia.",
  plan_input: "Informe ao menos um concurso, um dia disponivel, horas por dia validas e a data da prova.",
  generation_failed: "A geracao falhou e nenhum mock foi usado. Consulte o log do laboratorio e tente novamente."
};

export function getStudyGenerationErrorMessage(code: string | undefined) {
  return code && code in messages ? messages[code as StudyGenerationErrorCode] : undefined;
}

export function classifyStudyGenerationError(error: unknown): StudyGenerationFailure {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const normalized = rawMessage.toLocaleLowerCase("en-US");
  const aiLogId = readAiLogId(error);

  if (normalized.includes("401") && normalized.includes("insufficient permissions")) {
    return failure("provider_permission", aiLogId);
  }

  if (normalized.includes("401") || normalized.includes("incorrect api key") || normalized.includes("invalid api key")) {
    return failure("provider_authentication", aiLogId);
  }

  if (normalized.includes("429") || normalized.includes("quota") || normalized.includes("rate limit")) {
    return failure("provider_quota", aiLogId);
  }

  if (normalized.includes("zod") || normalized.includes("expected ") || normalized.includes("validation")) {
    return failure("provider_validation", aiLogId);
  }

  if (normalized.includes("required") || normalized.includes("missing_configuration")) {
    return failure("provider_configuration", aiLogId);
  }

  if (normalized.includes("requires_approved_context")) {
    return failure("approved_context_required", aiLogId);
  }

  return failure("generation_failed", aiLogId);
}

function readAiLogId(error: unknown) {
  if (!error || typeof error !== "object" || !("aiLogId" in error)) {
    return undefined;
  }

  return typeof error.aiLogId === "string" ? error.aiLogId : undefined;
}

function failure(code: StudyGenerationErrorCode, aiLogId?: string): StudyGenerationFailure {
  return aiLogId ? { code, message: messages[code], aiLogId } : { code, message: messages[code] };
}
