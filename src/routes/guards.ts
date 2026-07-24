import {
  ADMIN_LOGIN_ROUTE,
  ADMIN_ROUTE_PREFIX,
  PRIVATE_ROUTE_PREFIXES,
  PUBLIC_ROUTES
} from "@/routes/constants";

export function isPublicRoute(pathname: string) {
  return PUBLIC_ROUTES.some((route) => route === pathname);
}

export function isPrivateRoute(pathname: string) {
  return PRIVATE_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isAdminRoute(pathname: string) {
  return pathname === ADMIN_ROUTE_PREFIX || pathname.startsWith(`${ADMIN_ROUTE_PREFIX}/`);
}

export function isLoginRoute(pathname: string) {
  return pathname === "/login" || pathname === ADMIN_LOGIN_ROUTE;
}
