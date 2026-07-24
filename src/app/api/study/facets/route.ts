import { NextResponse, type NextRequest } from "next/server";
import { requireCurrentUserId } from "@/lib/current-user";
import { searchStudyFacetOptions, type StudyFacetKind } from "@/study/question-facets";

const facetKinds: StudyFacetKind[] = ["concurso", "cargo", "banca", "materia"];

export async function GET(request: NextRequest) {
  try {
    await requireCurrentUserId();
  } catch {
    return NextResponse.json({ ok: false, error: "student_auth_required" }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams;
  const kind = searchParams.get("kind") || "concurso";
  const query = searchParams.get("q") || "";
  const limit = clampLimit(searchParams.get("limit"));

  if (!isStudyFacetKind(kind)) {
    return NextResponse.json({ ok: false, error: "invalid_facet_kind" }, { status: 400 });
  }

  const items = await searchStudyFacetOptions(kind, query, limit);

  return NextResponse.json({ ok: true, items });
}

function isStudyFacetKind(value: string): value is StudyFacetKind {
  return facetKinds.includes(value as StudyFacetKind);
}

function clampLimit(value: string | null) {
  const parsed = Number(value || 20);

  if (!Number.isInteger(parsed)) return 20;

  return Math.max(1, Math.min(parsed, 50));
}
