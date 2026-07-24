import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { getAppConfig } from "@/config";

export type TextModelRole = "strong" | "cheap";

type GenerateStructuredOutputInput<TSchema extends z.ZodTypeAny> = {
  role: TextModelRole;
  prompt: string;
  schema: TSchema;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  normalizeOutput?: (value: unknown) => unknown;
};

export async function generateStructuredOutput<TSchema extends z.ZodTypeAny>(
  input: GenerateStructuredOutputInput<TSchema>
): Promise<z.infer<TSchema>> {
  const config = getAppConfig();
  const apiKey = input.apiKey ?? config.OPENAI_API_KEY;
  const model = input.model ?? (input.role === "strong" ? config.AI_MODEL_STRONG : config.AI_MODEL_CHEAP);
  const fetchImpl = input.fetchImpl ?? fetch;
  const responseSchema = normalizeOpenAiSchema(zodToJsonSchema(input.schema, {
    target: "openAi",
    $refStrategy: "none"
  }));

  if (!apiKey) {
    throw new Error("openai_api_key_required");
  }

  if (!model) {
    throw new Error(`ai_model_${input.role}_required`);
  }

  const response = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "Return only valid JSON matching the requested schema." },
        { role: "user", content: input.prompt }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "structured_response",
          strict: true,
          schema: responseSchema
        }
      }
    })
  });

  if (!response.ok) {
    const providerMessage = await readProviderError(response);
    throw new Error(`openai_text_generation_failed:${response.status}${providerMessage ? `:${providerMessage}` : ""}`);
  }

  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const output = body.choices?.[0]?.message?.content;

  if (!output) {
    throw new Error("openai_text_generation_empty_response");
  }

  const parsedOutput = JSON.parse(output) as unknown;
  return input.schema.parse(input.normalizeOutput ? input.normalizeOutput(parsedOutput) : parsedOutput);
}

async function readProviderError(response: Response) {
  const body = await response.text();

  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } };
    return parsed.error?.message?.replace(/\s+/g, " ").slice(0, 600) ?? "";
  } catch {
    return body.replace(/\s+/g, " ").slice(0, 600);
  }
}

function normalizeOpenAiSchema(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeOpenAiSchema);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const normalized = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, normalizeOpenAiSchema(child)])
  ) as Record<string, unknown>;

  if (normalized.exclusiveMinimum === true && typeof normalized.minimum === "number") {
    normalized.exclusiveMinimum = normalized.minimum;
    delete normalized.minimum;
  } else if (normalized.exclusiveMinimum === false) {
    delete normalized.exclusiveMinimum;
  }

  if (normalized.exclusiveMaximum === true && typeof normalized.maximum === "number") {
    normalized.exclusiveMaximum = normalized.maximum;
    delete normalized.maximum;
  } else if (normalized.exclusiveMaximum === false) {
    delete normalized.exclusiveMaximum;
  }

  return normalized;
}