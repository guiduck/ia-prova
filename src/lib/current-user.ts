import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, USER_COOKIE_NAME } from "@/lib/auth-cookies";
import { getBootstrapAdminToken } from "@/lib/admin-auth";

const DEFAULT_BOOTSTRAP_USER_ID = "dev-user";

export type CurrentUserCookieInput = {
  adminCookie?: string;
  userCookie?: string;
  adminToken?: string;
  bootstrapUserId?: string;
};

export function getBootstrapUserId() {
  return process.env.BOOTSTRAP_USER_ID || DEFAULT_BOOTSTRAP_USER_ID;
}

export function resolveCurrentUserId(input: CurrentUserCookieInput) {
  const userCookie = input.userCookie?.trim();

  if (userCookie) {
    return userCookie;
  }

  const expectedAdminToken = input.adminToken ?? getBootstrapAdminToken();

  if (input.adminCookie === expectedAdminToken) {
    return input.bootstrapUserId ?? getBootstrapUserId();
  }

  return null;
}

export async function getCurrentUserId() {
  const cookieStore = await cookies();

  return resolveCurrentUserId({
    adminCookie: cookieStore.get(ADMIN_COOKIE_NAME)?.value,
    userCookie: cookieStore.get(USER_COOKIE_NAME)?.value
  });
}

export async function requireCurrentUserId() {
  const userId = await getCurrentUserId();

  if (!userId) {
    throw new Error("student_auth_required");
  }

  return userId;
}