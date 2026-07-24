import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE_NAME } from "@/lib/auth-cookies";
import { LOGIN_ROUTE } from "@/routes/constants";

export type BootstrapAdmin = {
  email: string;
  role: "admin";
};

const DEFAULT_BOOTSTRAP_TOKEN = "dev-admin";
const DEFAULT_BOOTSTRAP_EMAIL = "admin@ia-prova.local";

export function getBootstrapAdminToken() {
  return process.env.ADMIN_BOOTSTRAP_TOKEN || DEFAULT_BOOTSTRAP_TOKEN;
}

export function getBootstrapAdminEmail() {
  return process.env.ADMIN_BOOTSTRAP_EMAIL || DEFAULT_BOOTSTRAP_EMAIL;
}

export function getAdminFromRequest(request: NextRequest): BootstrapAdmin | null {
  const expected = getBootstrapAdminToken();
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : null;
  const headerToken = request.headers.get("x-admin-token");
  const cookieToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;

  if (bearer === expected || headerToken === expected || cookieToken === expected) {
    return { email: getBootstrapAdminEmail(), role: "admin" };
  }

  return null;
}

export function requireAdminFromRequest(request: NextRequest): BootstrapAdmin {
  const admin = getAdminFromRequest(request);

  if (!admin) {
    throw new Error("admin_auth_required");
  }

  return admin;
}

export async function requireAdmin(): Promise<BootstrapAdmin> {
  const expected = getBootstrapAdminToken();
  const headerStore = await headers();
  const cookieStore = await cookies();
  const headerToken = headerStore.get("x-admin-token");
  const cookieToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

  if (headerToken === expected || cookieToken === expected) {
    return { email: getBootstrapAdminEmail(), role: "admin" };
  }

  redirect(LOGIN_ROUTE);
}

export async function getAdminFromServerContext(): Promise<BootstrapAdmin | null> {
  const expected = getBootstrapAdminToken();
  const headerStore = await headers();
  const cookieStore = await cookies();
  const headerToken = headerStore.get("x-admin-token");
  const cookieToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

  if (headerToken === expected || cookieToken === expected) {
    return { email: getBootstrapAdminEmail(), role: "admin" };
  }

  return null;
}
