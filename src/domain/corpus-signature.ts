import { createHash } from "node:crypto";

export type CorpusSignatureInput = {
  scopeType: string;
  filterHash: string;
  approvedQuestionCount: number;
  latestApprovedAt?: Date | string | null;
  aggregateHash: string;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDimensions: number;
  textRecipeVersion: string;
  sourceLicenseHash: string;
};

export function buildCorpusSignature(input: CorpusSignatureInput): string {
  const payload = {
    ...input,
    latestApprovedAt:
      input.latestApprovedAt instanceof Date
        ? input.latestApprovedAt.toISOString()
        : input.latestApprovedAt || null
  };

  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
