import type { QuestionsQueryState } from "@/app/(private)/admin/questions/types";

export function buildFacetHref(queryState: QuestionsQueryState, field: string, value: string) {
  return buildQueryHref(queryState, {
    [field]: value,
    questionsPage: 1
  });
}

export function buildQueryHref(queryState: QuestionsQueryState, updates: Record<string, string | number>) {
  const params = new URLSearchParams();

  for (const [key, currentValue] of Object.entries(queryState.filters)) {
    if (currentValue) {
      params.set(key, currentValue);
    }
  }

  params.set("questionsPage", String(queryState.questionsPage));
  params.set("questionsPageSize", String(queryState.questionsPageSize));
  params.set("materiaPage", String(queryState.facetPages.materia));
  params.set("bancaPage", String(queryState.facetPages.banca));
  params.set("cargoPage", String(queryState.facetPages.cargo));
  params.set("anoPage", String(queryState.facetPages.ano));
  params.set("concursoPage", String(queryState.facetPages.concurso));

  for (const [key, currentValue] of Object.entries(queryState.facetSearches)) {
    if (currentValue) {
      params.set(`${key}Facet`, currentValue);
    }
  }

  for (const [key, value] of Object.entries(updates)) {
    if (value === "") {
      params.delete(key);
    } else {
      params.set(key, String(value));
    }
  }

  return params.toString();
}