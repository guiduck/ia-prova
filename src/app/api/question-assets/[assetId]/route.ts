import { NextResponse, type NextRequest } from "next/server";
import { getAdminFromRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ assetId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { assetId } = await context.params;
  const admin = getAdminFromRequest(request);
  const asset = await prisma.questionAsset.findUnique({
    where: { id: assetId },
    include: {
      associations: {
        include: {
          question: {
            select: {
              availabilityStatus: true
            }
          }
        }
      }
    }
  });

  if (!asset || !asset.data) {
    return NextResponse.json({ ok: false, error: "asset_not_found" }, { status: 404 });
  }

  const hasApprovedQuestion = asset.associations.some(
    (association) => association.question.availabilityStatus === "approved"
  );

  if (!admin && !hasApprovedQuestion) {
    return NextResponse.json({ ok: false, error: "asset_not_available" }, { status: 404 });
  }

  return new NextResponse(asset.data, {
    headers: {
      "content-type": asset.mimeType,
      "content-length": String(asset.byteSize),
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      etag: `"${asset.sha256}"`
    }
  });
}
