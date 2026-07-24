import { NextResponse, type NextRequest } from "next/server";
import { getAdminFromRequest, type BootstrapAdmin } from "@/lib/admin-auth";

export type AdminRouteContext = {
  admin: BootstrapAdmin;
};

export function requireAdminRoute(request: NextRequest): AdminRouteContext | NextResponse {
  const admin = getAdminFromRequest(request);

  if (!admin) {
    return NextResponse.json({ ok: false, error: "admin_auth_required" }, { status: 401 });
  }

  return { admin };
}

export function isAdminRouteContext(value: AdminRouteContext | NextResponse): value is AdminRouteContext {
  return !(value instanceof NextResponse);
}
