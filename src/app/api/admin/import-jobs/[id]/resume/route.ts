import { NextResponse, type NextRequest } from "next/server";
import { startQuestionImportWorker } from "@/import/import-worker-process";
import { prisma } from "@/lib/prisma";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const admin = requireAdminRoute(request);

  if (!isAdminRouteContext(admin)) {
    return admin;
  }

  const { id } = await context.params;
  const existing = await prisma.questionImportJob.findUnique({ where: { id } });

  if (!existing) {
    return NextResponse.json({ ok: false, error: "import_job_not_found" }, { status: 404 });
  }

  if (existing.status === "completed" || existing.status === "cancelled") {
    return NextResponse.json({ ok: false, error: "import_job_not_resumable" }, { status: 409 });
  }

  const pid = startQuestionImportWorker({ jobId: id });

  return NextResponse.json({ ok: true, jobId: id, workerPid: pid });
}
