import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const admin = requireAdminRoute(request);

  if (!isAdminRouteContext(admin)) {
    return admin;
  }

  const { id } = await context.params;
  const job = await prisma.questionImportJob.findUnique({
    where: { id },
    include: {
      files: {
        orderBy: { createdAt: "desc" },
        include: {
          questions: {
            take: 20,
            include: {
              question: {
                select: {
                  id: true,
                  availabilityStatus: true,
                  originType: true,
                  statement: true,
                  banca: true,
                  ano: true,
                  materiaAssunto: true,
                  sourceQuestionId: true,
                  parseWarnings: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!job) {
    return NextResponse.json({ ok: false, error: "import_job_not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, job });
}
