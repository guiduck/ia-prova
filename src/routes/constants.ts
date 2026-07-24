import type { PrivateRoutePrefix, PublicRoute } from "@/routes/types";

export const ROOT_ROUTE = "/";
export const LANDING_ROUTE = "/landing";
export const LOGIN_ROUTE = "/login";
export const ADMIN_LOGIN_ROUTE = "/admin/login";
export const DEFAULT_AUTHENTICATED_ROUTE = "/admin";

export const PUBLIC_ROUTES = [ROOT_ROUTE, LANDING_ROUTE, LOGIN_ROUTE, ADMIN_LOGIN_ROUTE, "/pwa", "/leads"] as const satisfies readonly PublicRoute[];

export const PRIVATE_ROUTE_PREFIXES = ["/admin", "/plans", "/cadernos", "/simulados"] as const satisfies readonly PrivateRoutePrefix[];

export const ADMIN_ROUTE_PREFIX = "/admin";
