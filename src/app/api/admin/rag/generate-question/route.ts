import { NextResponse, type NextRequest } from "next/server";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";
import { logError } from "@/lib/logger";
import { generateRagQuestion } from "@/rag/ai-lab";

export async function POST(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  try {
    const body = await request.json();
    const result = await generateRagQuestion({
      ragRetrievalId: body.ragRetrievalId,
      prompt: body.prompt,
      sourceUserId: context.admin.email
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    logError("api.admin.rag.generate_question", error, { event: "rag_generate_question_failed" });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
