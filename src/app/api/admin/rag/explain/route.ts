import { NextResponse, type NextRequest } from "next/server";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";
import { logError } from "@/lib/logger";
import { generateRagExplanation } from "@/rag/ai-lab";

export async function POST(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  try {
    const body = await request.json();
    const result = await generateRagExplanation({
      ragRetrievalId: body.ragRetrievalId,
      questionId: body.questionId,
      prompt: body.prompt
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("api.admin.rag.explain", error, { event: "rag_explain_failed" });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
