import { getAppConfig } from "@/config";

export type EmbeddingProvider = {
  provider: string;
  model: string;
  dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
};

type OpenAIEmbeddingOptions = {
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
};

export function createOpenAIEmbeddingProvider(options: OpenAIEmbeddingOptions = {}): EmbeddingProvider {
  const config = getAppConfig();
  const apiKey = options.apiKey ?? config.OPENAI_API_KEY;
  const model = options.model ?? config.AI_MODEL_EMBEDDING;
  const fetchImpl = options.fetchImpl ?? fetch;

  if (!apiKey) {
    throw new Error("openai_api_key_required");
  }

  if (!model) {
    throw new Error("ai_model_embedding_required");
  }

  return {
    provider: "openai",
    model,
    dimensions: 0,
    async embed(texts) {
      const response = await fetchImpl("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model,
          input: texts
        })
      });

      if (!response.ok) {
        throw new Error(`openai_embedding_failed:${response.status}`);
      }

      const body = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
      const vectors = body.data?.map((item) => item.embedding || []) || [];

      if (vectors.length !== texts.length || vectors.some((vector) => vector.length === 0)) {
        throw new Error("openai_embedding_invalid_response");
      }

      return vectors;
    }
  };
}
