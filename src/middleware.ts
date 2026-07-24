import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, USER_COOKIE_NAME } from "@/lib/auth-cookies";
import { DEFAULT_AUTHENTICATED_ROUTE, LOGIN_ROUTE } from "@/routes/constants";
import { isAdminRoute, isLoginRoute, isPrivateRoute, isPublicRoute } from "@/routes/guards";

const DEFAULT_BOOTSTRAP_TOKEN = "dev-admin";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const adminToken = process.env.ADMIN_BOOTSTRAP_TOKEN || DEFAULT_BOOTSTRAP_TOKEN;
  const hasAdminCookie = request.cookies.get(ADMIN_COOKIE_NAME)?.value === adminToken;
  const hasUserCookie = request.cookies.has(USER_COOKIE_NAME);
  const isLoginPage = isLoginRoute(pathname);
  const isAdminPage = isAdminRoute(pathname);
  const isExplicitPrivateRoute = isPrivateRoute(pathname);

  if (isLoginPage && hasAdminCookie) {
    return NextResponse.redirect(new URL(DEFAULT_AUTHENTICATED_ROUTE, request.url));
  }

  if (isAdminPage && !isLoginPage && !hasAdminCookie) {
    return NextResponse.redirect(new URL(LOGIN_ROUTE, request.url));
  }

  if (isPublicRoute(pathname)) {
    return NextResponse.next();
  }

  if (isExplicitPrivateRoute && !hasAdminCookie && !hasUserCookie) {
    return NextResponse.redirect(new URL(LOGIN_ROUTE, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/((?!api|_next/static|_next/image|favicon.ico).*)"]
};
