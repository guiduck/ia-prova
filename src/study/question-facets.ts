import type { QuestionFacetKind } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/prisma";

export type StudyFacetKind = "concurso" | "cargo" | "banca" | "materia";
export type StudyFacetOption = { value: string; count: number };

export async function getStudyFacetOptions(
  kinds: StudyFacetKind[],
  limit = 100
): Promise<Record<StudyFacetKind, StudyFacetOption[]>> {
  const boundedLimit = Math.max(1, Math.min(limit, 200));
  const entries = await Promise.all(
    kinds.map(async (kind) => {
      const facets = await searchStudyFacetOptions(kind, "", boundedLimit);

      if (kind === "materia" || kind === "cargo") {
        return [kind, facets] as const;
      }

      const fallbackValues = kind === "banca"
        ? await getExamScopeBancas(boundedLimit)
        : await getExamScopeContests(boundedLimit);

      return [kind, mergeFacetOptions(facets, fallbackValues).slice(0, boundedLimit)] as const;
    })
  );

  const result: Record<StudyFacetKind, StudyFacetOption[]> = {
    concurso: [],
    cargo: [],
    banca: [],
    materia: []
  };

  for (const [kind, options] of entries) {
    result[kind] = options;
  }

  return result;
}

export async function searchStudyFacetOptions(
  kind: StudyFacetKind,
  query: string,
  limit = 20
): Promise<StudyFacetOption[]> {
  const boundedLimit = Math.max(1, Math.min(limit, 50));
  const normalizedQuery = query.trim();

  return defaultPrisma.questionFilterFacet.findMany({
    where: {
      kind: kind as QuestionFacetKind,
      ...(normalizedQuery ? { value: { contains: normalizedQuery, mode: "insensitive" } } : {})
    },
    orderBy: [{ count: "desc" }, { value: "asc" }],
    take: boundedLimit,
    select: { value: true, count: true }
  });
}

async function getExamScopeBancas(limit: number): Promise<StudyFacetOption[]> {
  const scopes = await defaultPrisma.examScope.findMany({
    where: { active: true, banca: { not: null } },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { banca: true },
    distinct: ["banca"]
  });

  return scopes.flatMap((scope) => scope.banca ? [{ value: scope.banca, count: 0 }] : []);
}

async function getExamScopeContests(limit: number): Promise<StudyFacetOption[]> {
  const scopes = await defaultPrisma.examScope.findMany({
    where: { active: true, concurso: { not: null } },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { concurso: true },
    distinct: ["concurso"]
  });

  return scopes.flatMap((scope) => scope.concurso ? [{ value: scope.concurso, count: 0 }] : []);
}

function mergeFacetOptions(primary: StudyFacetOption[], fallback: StudyFacetOption[]) {
  const values = new Map(primary.map((option) => [option.value.toLocaleLowerCase("pt-BR"), option]));

  for (const option of fallback) {
    const key = option.value.toLocaleLowerCase("pt-BR");
    if (!values.has(key)) {
      values.set(key, option);
    }
  }

  return [...values.values()];
}
