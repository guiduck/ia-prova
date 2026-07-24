import { z } from "zod";

const numberFromEnv = z
  .union([z.string(), z.number(), z.undefined()])
  .transform((value) => {
    if (value === undefined || value === "") {
      return undefined;
    }

    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  });

const booleanFromEnv = z
  .union([z.string(), z.boolean(), z.undefined()])
  .transform((value) => value === true || value === "true" || value === "1");

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

export const appConfigSchema = z.object({
  DATABASE_URL: optionalString,
  ADMIN_BOOTSTRAP_TOKEN: z.string().default("dev-admin"),
  ADMIN_BOOTSTRAP_EMAIL: z.string().email().default("admin@ia-prova.local"),
  OPENAI_API_KEY: optionalString,
  AI_MODEL_STRONG: optionalString,
  AI_MODEL_CHEAP: optionalString,
  AI_MODEL_EMBEDDING: optionalString,
  STUDY_GENERATION_PROVIDER_MODE: z.enum(["mock", "real"]).default("mock"),
  STUDY_GENERATION_ALLOW_MOCK_FALLBACK: booleanFromEnv.default(false),
  MAX_IMAGE_ASSET_BYTES: numberFromEnv.pipe(z.number().int().positive().default(52_428_800)),
  GENERATED_QUESTION_MIN_RATED_EXPOSURES: numberFromEnv.pipe(z.number().int().positive().default(20)),
  GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO: numberFromEnv.pipe(z.number().min(0).max(1).default(0.8)),
  GENERATED_QUESTION_RETIRE_POSITIVE_RATIO: numberFromEnv.pipe(z.number().min(0).max(1).default(0.6)),
  WORKER_BATCH_SIZE: numberFromEnv.pipe(z.number().int().positive().default(100))
});

export type AppConfig = z.infer<typeof appConfigSchema>;

export function parseAppConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  return appConfigSchema.parse(env);
}

export function getAppConfig(): AppConfig {
  return parseAppConfig();
}
