import { NextResponse, type NextRequest } from "next/server";
import { getAdminFromRequest } from "@/lib/admin-auth";

export function GET(request: NextRequest) {
  const admin = getAdminFromRequest(request);

  if (!admin) {
    return NextResponse.json({ ok: false, error: "admin_auth_required" }, { status: 401 });
  }

  return NextResponse.json({
    ok: true,
    admin
  });
}
