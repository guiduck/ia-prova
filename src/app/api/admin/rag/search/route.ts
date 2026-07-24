import { NextResponse, type NextRequest } from "next/server";
import { createOpenAIEmbeddingProvider } from "@/lib/ai/openai-embedding";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";
import { logError } from "@/lib/logger";
import { runRagRetrieval } from "@/rag/retrieval";

export async function POST(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  try {
    const body = await request.json();
    const provider = createOpenAIEmbeddingProvider();
    const result = await runRagRetrieval({
      provider,
      query: body.query,
      useCase: body.useCase,
      filters: body.filters,
      requestedQuantity: body.requestedQuantity,
      forceRefresh: body.forceRefresh
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("api.admin.rag.search", error, { event: "rag_search_failed" });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
