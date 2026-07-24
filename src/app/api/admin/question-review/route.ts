import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRouteContext, requireAdminRoute } from "@/lib/admin-route";

export async function GET(request: NextRequest) {
  const admin = requireAdminRoute(request);

  if (!isAdminRouteContext(admin)) {
    return admin;
  }

  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "needs_review";
  const sourceName = url.searchParams.get("sourceName") || undefined;
  const warning = url.searchParams.get("warning") || undefined;
  const imageCandidate = url.searchParams.get("imageCandidate") === "true";

  const questions = await prisma.question.findMany({
    where: {
      availabilityStatus: status as never,
      sourceName,
      ...(warning
        ? {
            parseWarnings: {
              array_contains: warning
            }
          }
        : {}),
      ...(imageCandidate
        ? {
            assetAssociations: {
              some: {
                status: "candidate"
              }
            }
          }
        : {})
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      assetAssociations: {
        include: {
          asset: {
            select: {
              id: true,
              mimeType: true,
              byteSize: true,
              sha256: true,
              width: true,
              height: true,
              pageNumber: true
            }
          }
        }
      },
      importFileLinks: {
        take: 5,
        include: {
          importFile: {
            select: {
              id: true,
              fileName: true,
              sourceType: true,
              licenseStatus: true,
              warningCount: true
            }
          }
        }
      }
    }
  });

  return NextResponse.json({ ok: true, questions });
}
