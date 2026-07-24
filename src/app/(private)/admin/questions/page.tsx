import type { Prisma, QuestionAvailabilityStatus } from "@prisma/client";
import { AdminShell } from "@/app/_components/AdminShell";
import { EmptyState } from "@/app/_components/EmptyState";
import { FacetList } from "@/app/(private)/admin/questions/_components/facet-list";
import { PaginationBar } from "@/app/(private)/admin/questions/_components/pagination-bar";
import { QuestionCard } from "@/app/(private)/admin/questions/_components/question-card";
import { QuestionFilterBar } from "@/app/(private)/admin/questions/_components/question-filter-bar";
import { FACET_PAGE_SIZE, QUESTION_PAGE_SIZE_OPTIONS, statusOptions } from "@/app/(private)/admin/questions/constants";
import { buildQueryHref } from "@/app/(private)/admin/questions/query-params";
import type { FacetField, FacetPage, QuestionFilters, QuestionsPageProps, QuestionsQueryState } from "@/app/(private)/admin/questions/types";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function QuestionsPage({ searchParams }: QuestionsPageProps) {
  const params = await searchParams;
  const queryState = normalizeQueryState(params);
  const filters = queryState.filters;
  const where = buildWhere(filters);
  const hasFilters = hasActiveFilters(filters);
  const [questions, total, subjects, bancas, cargos, anos, concursos] = await Promise.all([
    fetchFilteredQuestions(hasFilters, where, queryState),
    hasFilters ? prisma.question.count({ where }) : Promise.resolve(null),
    getFacetPage("materia", "Materias", "materiaPage", "materiaFacet", queryState.facetPages.materia, queryState.facetSearches.materia),
    getFacetPage("banca", "Bancas", "bancaPage", "bancaFacet", queryState.facetPages.banca, queryState.facetSearches.banca),
    getFacetPage("cargo", "Cargos", "cargoPage", "cargoFacet", queryState.facetPages.cargo, queryState.facetSearches.cargo),
    getFacetPage("ano", "Anos", "anoPage", "anoFacet", queryState.facetPages.ano, queryState.facetSearches.ano),
    getFacetPage("concurso", "Concursos", "concursoPage", "concursoFacet", queryState.facetPages.concurso, queryState.facetSearches.concurso)
  ]);
  const questionTotalPages = total ? Math.max(1, Math.ceil(total / queryState.questionsPageSize)) : 1;
  const hasQuestions = questions.length > 0;

  return (
    <AdminShell active="questions">
      <span className="status">Banco de questoes</span>
      <h1 className="page-title">Questoes</h1>
      <p className="lead">
        Explore o corpus por materia e banca como recorte principal. Concurso pode refinar o contexto; cargo e apenas diagnostico bruto do corpus.
      </p>

      <QuestionFilterBar queryState={queryState} />

      <section className="facet-grid">
        <FacetList facet={subjects} queryState={queryState} />
        <FacetList facet={bancas} queryState={queryState} />
        <FacetList facet={cargos} queryState={queryState} />
        <FacetList facet={anos} queryState={queryState} />
        <FacetList facet={concursos} queryState={queryState} />
      </section>

      {hasFilters && <ResultSummary page={queryState.questionsPage} questionCount={questions.length} total={total} totalPages={questionTotalPages} />}
      {!hasFilters && (
        <EmptyState
          title="Aplique um filtro para listar questoes"
          body="Use a busca acima ou clique em uma faceta. A pagina inicial nao varre o corpus inteiro."
        />
      )}
      {hasFilters && !hasQuestions && (
        <EmptyState title="Nenhuma questao encontrada" body="Ajuste os filtros ou rode um import aprovado para popular o corpus." />
      )}
      {hasQuestions && (
        <div className="question-list">
          {questions.map((question) => (
            <QuestionCard question={question} key={question.id} />
          ))}
        </div>
      )}
      {hasFilters && Boolean(total) && (
        <PaginationBar
          page={queryState.questionsPage}
          pageSize={queryState.questionsPageSize}
          total={total || 0}
          totalPages={questionTotalPages}
          previousHref={buildQueryHref(queryState, { questionsPage: queryState.questionsPage - 1 })}
          nextHref={buildQueryHref(queryState, { questionsPage: queryState.questionsPage + 1 })}
        />
      )}
    </AdminShell>
  );
}

async function fetchFilteredQuestions(hasFilters: boolean, where: Prisma.QuestionWhereInput, queryState: QuestionsQueryState) {
  if (!hasFilters) {
    return [];
  }

  return prisma.question.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    skip: (queryState.questionsPage - 1) * queryState.questionsPageSize,
    take: queryState.questionsPageSize,
    include: {
      assetAssociations: {
        include: {
          asset: true
        },
        orderBy: { createdAt: "asc" }
      }
    }
  });
}

async function getFacetPage(field: FacetField, title: string, pageParam: string, searchParam: string, page: number, search: string): Promise<FacetPage> {
  const where: Prisma.QuestionFilterFacetWhereInput = { kind: field };

  if (search) {
    where.value = { contains: search, mode: "insensitive" };
  }

  const [items, total] = await Promise.all([
    prisma.questionFilterFacet.findMany({
      where,
      orderBy: [{ count: "desc" }, { value: "asc" }],
      skip: (page - 1) * FACET_PAGE_SIZE,
      take: FACET_PAGE_SIZE
    }),
    prisma.questionFilterFacet.count({ where })
  ]);

  return {
    field,
    title,
    pageParam,
    searchParam,
    search,
    page,
    pageSize: FACET_PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / FACET_PAGE_SIZE)),
    items: items.map((item) => ({ label: item.value, count: item.count }))
  };
}

function normalizeQueryState(params: Record<string, string | string[] | undefined>): QuestionsQueryState {
  return {
    filters: normalizeFilters(params),
    questionsPage: pageNumber(single(params.questionsPage)),
    questionsPageSize: pageSize(single(params.questionsPageSize), QUESTION_PAGE_SIZE_OPTIONS, 30),
    facetPages: {
      materia: pageNumber(single(params.materiaPage)),
      banca: pageNumber(single(params.bancaPage)),
      cargo: pageNumber(single(params.cargoPage)),
      ano: pageNumber(single(params.anoPage)),
      concurso: pageNumber(single(params.concursoPage))
    },
    facetSearches: {
      materia: single(params.materiaFacet),
      banca: single(params.bancaFacet),
      cargo: single(params.cargoFacet),
      ano: single(params.anoFacet),
      concurso: single(params.concursoFacet)
    }
  };
}

function normalizeFilters(params: Record<string, string | string[] | undefined>): QuestionFilters {
  return {
    materia: single(params.materia),
    banca: single(params.banca),
    concurso: single(params.concurso),
    cargo: single(params.cargo),
    ano: single(params.ano),
    status: single(params.status),
    hasImages: single(params.hasImages)
  };
}

function hasActiveFilters(filters: QuestionFilters) {
  return Boolean(filters.concurso || filters.cargo || filters.banca || filters.materia || filters.ano || filters.status || filters.hasImages);
}

function buildWhere(filters: QuestionFilters): Prisma.QuestionWhereInput {
  const where: Prisma.QuestionWhereInput = {};

  if (filters.concurso) {
    where.concurso = { contains: filters.concurso, mode: "insensitive" };
  }

  if (filters.cargo) {
    where.cargo = { contains: filters.cargo, mode: "insensitive" };
  }

  if (filters.banca) {
    where.banca = { contains: filters.banca, mode: "insensitive" };
  }

  if (filters.materia) {
    where.materiaAssunto = { contains: filters.materia, mode: "insensitive" };
  }

  if (filters.ano && Number.isInteger(Number(filters.ano))) {
    where.ano = Number(filters.ano);
  }

  if (isStatus(filters.status)) {
    where.availabilityStatus = filters.status;
  }

  if (filters.hasImages === "true") {
    where.assetAssociations = {
      some: {}
    };
  }

  return where;
}

function single(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function pageNumber(value: string) {
  const parsed = Number(value || 1);

  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed;
  }

  return 1;
}

function pageSize(value: string, options: number[], fallback: number) {
  const parsed = Number(value || fallback);

  if (options.includes(parsed)) {
    return parsed;
  }

  return fallback;
}

function isStatus(value: string): value is QuestionAvailabilityStatus {
  return statusOptions.includes(value as QuestionAvailabilityStatus);
}

function ResultSummary({
  page,
  questionCount,
  total,
  totalPages
}: {
  page: number;
  questionCount: number;
  total: number | null;
  totalPages: number;
}) {
  return (
    <div className="result-summary">
      <strong>{total?.toLocaleString("pt-BR")}</strong> questoes encontradas
      {Boolean(total) && (
        <span>
          {" "}
          mostrando {questionCount} resultados, pagina {page.toLocaleString("pt-BR")} de {totalPages.toLocaleString("pt-BR")}
        </span>
      )}
    </div>
  );
}


