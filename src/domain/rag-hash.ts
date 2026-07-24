import { createHash } from "node:crypto";

export type RagFilters = {
  concurso?: string;
  cargo?: string;
  banca?: string;
  materia?: string;
  topic?: string;
};

export function normalizeRagQuery(query: string) {
  return query.replace(/\s+/g, " ").trim().toLowerCase();
}

export function normalizeRagFilters(filters: RagFilters = {}): RagFilters {
  return Object.fromEntries(
    Object.entries(filters)
      .map(([key, value]) => [key, value?.replace(/\s+/g, " ").trim()])
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .sort(([left], [right]) => left.localeCompare(right))
  );
}

export function stableHash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export function buildRagQueryHash(query: string) {
  return stableHash(normalizeRagQuery(query));
}

export function buildRagFilterHash(filters: RagFilters = {}) {
  return stableHash(normalizeRagFilters(filters));
}

export function buildRagScopeHash(filters: RagFilters = {}) {
  const normalized = normalizeRagFilters(filters);

  return stableHash({
    concurso: normalized.concurso,
    cargo: normalized.cargo,
    banca: normalized.banca,
    materia: normalized.materia,
    topic: normalized.topic
  });
}

export function buildSourceLicenseHash(filters: RagFilters = {}) {
  return stableHash({
    filters: normalizeRagFilters(filters),
    availabilityStatus: "approved",
    retrievableLicense: "permitted"
  });
}
