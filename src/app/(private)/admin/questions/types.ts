import type { Prisma } from "@prisma/client";

export type QuestionsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export type FacetField = "materia" | "banca" | "cargo" | "ano" | "concurso";

export type FacetPage = {
  field: FacetField;
  title: string;
  pageParam: string;
  searchParam: string;
  search: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  items: Array<{ label: string; count: number }>;
};

export type QuestionFilters = {
  materia: string;
  banca: string;
  concurso: string;
  cargo: string;
  ano: string;
  status: string;
  hasImages: string;
};

export type QuestionsQueryState = {
  filters: QuestionFilters;
  questionsPage: number;
  questionsPageSize: number;
  facetPages: Record<FacetField, number>;
  facetSearches: Record<FacetField, string>;
};

export type QuestionListItem = Prisma.QuestionGetPayload<{
  include: {
    assetAssociations: {
      include: {
        asset: true;
      };
    };
  };
}>;