import { NextResponse, type NextRequest } from "next/server";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  const logs = await prisma.aiGenerationLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      purpose: true,
      status: true,
      provider: true,
      model: true,
      promptVersion: true,
      latencyMs: true,
      error: true,
      ragRetrievalId: true,
      createdAt: true
    }
  });

  return NextResponse.json({ ok: true, logs });
}
