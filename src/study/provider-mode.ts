import { getAppConfig } from "@/config";
import { providerDiagnosticsSchema } from "@/domain/schemas";
import { resolveStudyProviderPolicy } from "@/domain/study-generation";

export function resolveStudyProviderDiagnostics(input: {
  mode?: "mock" | "real";
  hasOpenAiKey?: boolean;
  fallbackAllowed?: boolean;
  lastStatus?: string;
  lastError?: string | null;
} = {}) {
  const config = getAppConfig();
  const requestedMode = input.mode ?? config.STUDY_GENERATION_PROVIDER_MODE;
  const hasServerSecret = input.hasOpenAiKey ?? Boolean(config.OPENAI_API_KEY);
  const fallbackAllowed = input.fallbackAllowed ?? config.STUDY_GENERATION_ALLOW_MOCK_FALLBACK;
  const model = config.AI_MODEL_STRONG || "gpt-5.6-terra";
  const policy = resolveStudyProviderPolicy({ requestedMode, hasServerSecret, fallbackAllowed, model, lastError: input.lastError ?? undefined });

  return providerDiagnosticsSchema.parse({
    ...policy,
    lastStatus: input.lastStatus,
    lastError: input.lastError ?? undefined
  });
}