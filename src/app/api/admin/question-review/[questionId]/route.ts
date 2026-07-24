import { NextResponse, type NextRequest } from "next/server";
import { reviewActionSchema } from "@/domain/schemas";
import { prisma } from "@/lib/prisma";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";

type RouteContext = {
  params: Promise<{ questionId: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const admin = requireAdminRoute(request);

  if (!isAdminRouteContext(admin)) {
    return admin;
  }

  try {
    const { questionId } = await context.params;
    const body = await request.json();
    const parsed = reviewActionSchema.parse({
      ...body,
      questionId
    });

    if (parsed.action === "update_asset_association") {
      if (!parsed.assetAssociationId || !parsed.associationStatus) {
        return NextResponse.json(
          { ok: false, error: "asset_association_id_and_status_required" },
          { status: 400 }
        );
      }

      const association = await prisma.questionAssetAssociation.update({
        where: { id: parsed.assetAssociationId },
        data: {
          status: parsed.associationStatus,
          reviewedBy: admin.admin.email,
          reviewedAt: new Date()
        }
      });

      return NextResponse.json({ ok: true, association });
    }

    const nextStatus = parsed.action === "approve" ? "approved" : "blocked";
    const question = await prisma.question.update({
      where: { id: questionId },
      data: {
        availabilityStatus: nextStatus
      }
    });

    return NextResponse.json({ ok: true, question });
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
