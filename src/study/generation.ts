import type { PrismaClient } from "@prisma/client";
import type { z } from "zod";
import { getAppConfig } from "@/config";
import { generateStructuredOutput, type TextModelRole } from "@/lib/ai/openai-text";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { resolveStudyProviderDiagnostics } from "@/study/provider-mode";

export type StudyGenerationProvider = {
  provider: string;
  model: string;
  generate(input: { prompt: string; purpose: string; promptVersion: string }): Promise<unknown>;
};

export type GenerateStudyArtifactInput<TSchema extends z.ZodTypeAny> = {
  prisma?: PrismaClient;
  provider: StudyGenerationProvider;
  userId?: string;
  purpose: string;
  promptVersion: string;
  prompt: string;
  requestSummary: unknown;
  schema: TSchema;
  ragRetrievalId?: string;
};

export async function generateStudyArtifact<TSchema extends z.ZodTypeAny>(input: GenerateStudyArtifactInput<TSchema>) {
  const client = input.prisma ?? defaultPrisma;
  const startedAt = Date.now();

  try {
    const rawOutput = await input.provider.generate({
      prompt: input.prompt,
      purpose: input.purpose,
      promptVersion: input.promptVersion
    });
    const output = input.schema.parse(rawOutput) as z.infer<TSchema>;
    const log = await client.aiGenerationLog.create({
      data: {
        purpose: input.purpose,
        status: "succeeded",
        provider: input.provider.provider,
        model: input.provider.model,
        promptVersion: input.promptVersion,
        requestSummary: input.requestSummary as never,
        rawResponse: rawOutput as never,
        validatedOutput: output as never,
        latencyMs: Date.now() - startedAt,
        ragRetrievalId: input.ragRetrievalId,
        userId: input.userId
      }
    });

    return { output, log };
  } catch (error) {
    const log = await client.aiGenerationLog.create({
      data: {
        purpose: input.purpose,
        status: "failed",
        provider: input.provider.provider,
        model: input.provider.model,
        promptVersion: input.promptVersion,
        requestSummary: input.requestSummary as never,
        latencyMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
        ragRetrievalId: input.ragRetrievalId,
        userId: input.userId
      }
    });

    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { aiLogId: log.id });
  }
}

export function createMockStudyGenerationProvider(outputs: Record<string, unknown>): StudyGenerationProvider {
  return {
    provider: "mock",
    model: "mock-study-generator",
    async generate(input) {
      const output = outputs[input.purpose];
      if (!output) throw new Error(`mock_output_missing:${input.purpose}`);
      return output;
    }
  };
}

export function createOpenAIStudyGenerationProvider(input: {
  schemas: Record<string, z.ZodTypeAny>;
  role?: TextModelRole;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}): StudyGenerationProvider {
  const config = getAppConfig();
  const model = input.model ?? config.AI_MODEL_STRONG ?? "gpt-5.6-terra";

  return {
    provider: "openai",
    model,
    async generate(request) {
      const schema = input.schemas[request.purpose];
      if (!schema) throw new Error(`study_schema_missing:${request.purpose}`);
      return generateStructuredOutput({
        role: input.role ?? "strong",
        prompt: request.prompt,
        schema,
        apiKey: input.apiKey,
        model,
        fetchImpl: input.fetchImpl,
        normalizeOutput: normalizeStudyProviderOutput
      });
    }
  };
}

export function normalizeStudyProviderOutput(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeStudyProviderOutput);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, child]) => child !== null)
      .map(([key, child]) => [key, normalizeStudyProviderOutput(child)])
  );
}

export function createConfiguredStudyGenerationProvider(input: {
  schemas: Record<string, z.ZodTypeAny>;
  mockOutputs: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}) {
  const diagnostics = resolveStudyProviderDiagnostics();

  if (diagnostics.mode === "real" && diagnostics.canUseRealProvider) {
    return {
      diagnostics,
      provider: createOpenAIStudyGenerationProvider({ schemas: input.schemas, fetchImpl: input.fetchImpl })
    };
  }

  if (diagnostics.status === "missing_configuration") {
    throw new Error("study_provider_missing_configuration");
  }

  return { diagnostics, provider: createMockStudyGenerationProvider(input.mockOutputs) };
}