import { NextResponse, type NextRequest } from "next/server";
import { createImportJob } from "@/import/question-import";
import { prisma } from "@/lib/prisma";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";

export async function POST(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  try {
    const body = await request.json();
    const job = await createImportJob(
      {
        ...body,
        operatorUserId: context.admin.email
      },
      prisma
    );

    return NextResponse.json({ ok: true, job }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      },
      { status: 400 }
    );
  }
}

export async function GET(request: NextRequest) {
  const context = requireAdminRoute(request);

  if (!isAdminRouteContext(context)) {
    return context;
  }

  const jobs = await prisma.questionImportJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      files: {
        select: {
          id: true,
          fileName: true,
          warningCount: true,
          insertedCount: true,
          updatedCount: true,
          duplicateCount: true,
          reviewCount: true,
          rejectedCount: true,
          imageCount: true
        },
        take: 10,
        orderBy: { createdAt: "desc" }
      }
    }
  });

  return NextResponse.json({ ok: true, jobs });
}
