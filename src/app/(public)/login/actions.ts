"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE_NAME } from "@/lib/auth-cookies";
import { getBootstrapAdminEmail, getBootstrapAdminToken } from "@/lib/admin-auth";
import { DEFAULT_AUTHENTICATED_ROUTE, LOGIN_ROUTE } from "@/routes/constants";

export type LoginState = {
  error?: string;
};

export async function loginAdmin(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const token = String(formData.get("token") ?? "");
  const expectedEmail = getBootstrapAdminEmail().toLowerCase();
  const expectedToken = getBootstrapAdminToken();

  if (email !== expectedEmail || token !== expectedToken) {
    return { error: "Credenciais invalidas." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, expectedToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8
  });

  redirect(DEFAULT_AUTHENTICATED_ROUTE);
}

export async function logoutAdmin() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
  redirect(LOGIN_ROUTE);
}
