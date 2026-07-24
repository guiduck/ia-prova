import { NextResponse, type NextRequest } from "next/server";
import { type Prisma, type QuestionFacetKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";

const facetKinds: QuestionFacetKind[] = ["materia", "cargo", "ano", "concurso", "banca", "status"];

export async function GET(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  const searchParams = request.nextUrl.searchParams;
  const kindParam = searchParams.get("kind") || undefined;
  const query = searchParams.get("q")?.trim() || undefined;
  const page = clampPage(searchParams.get("page"));
  const pageSize = clampPageSize(searchParams.get("pageSize") ?? searchParams.get("limit"));

  if (kindParam && !isFacetKind(kindParam)) {
    return NextResponse.json({ ok: false, error: "invalid_facet_kind" }, { status: 400 });
  }

  const requestedKind = kindParam as QuestionFacetKind | undefined;
  const where: Prisma.QuestionFilterFacetWhereInput = {
    ...(requestedKind ? { kind: requestedKind } : {}),
    ...(query ? { value: { contains: query, mode: "insensitive" } } : {})
  };

  const [items, total] = await Promise.all([
    prisma.questionFilterFacet.findMany({
      where,
      orderBy: [{ count: "desc" }, { value: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize
    }),
    prisma.questionFilterFacet.count({ where })
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const payloadItems = items.map((facet) => ({
    kind: facet.kind,
    value: facet.value,
    count: facet.count,
    updatedAt: facet.updatedAt
  }));

  return NextResponse.json({
    ok: true,
    items: payloadItems,
    facets: payloadItems,
    total,
    page,
    pageSize,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1
  });
}

function isFacetKind(value: string): value is QuestionFacetKind {
  return facetKinds.includes(value as QuestionFacetKind);
}

function clampPage(value: string | null) {
  const parsed = Number(value || 1);

  if (!Number.isInteger(parsed)) return 1;

  return Math.max(1, parsed);
}

function clampPageSize(value: string | null) {
  const parsed = Number(value || 20);

  if (!Number.isInteger(parsed)) return 20;

  return Math.max(1, Math.min(parsed, 100));
}
