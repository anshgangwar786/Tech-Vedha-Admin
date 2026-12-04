// Admin site map: which dashboard page needs which permission.
// Used by useRoutePermission (AccessDenied gate). The sidebar declares the same
// permissions on its items. Client-safe.
//
// A route not listed here is open to any signed-in user (/dashboard, /dashboard/profile,
// and any page added later), so new pages never lock people out by accident.
// The APIs behind every page enforce permissions on the server regardless.

import { PERMISSIONS as P, type Permission } from "./permissions";

export type RouteRule = readonly [pattern: string, perm: Permission | readonly Permission[]];

export const ROUTE_ACCESS: readonly RouteRule[] = [
  // Website content
  ["/dashboard/site-pages/[key]", P.CONTENT_EDIT],
  ["/dashboard/menus/[part]", P.CONTENT_EDIT],

  ["/dashboard/media", P.MEDIA_MANAGE],
  // Either one opens the screen; each section shows only what the user may edit.
  ["/dashboard/seo", [P.SEO_MANAGE, P.SEO_SCRIPTS]],

  // Leads
  ["/dashboard/leads", P.LEADS_VIEW],
  ["/dashboard/whatsapp-clicks", P.LEADS_VIEW],
  ["/dashboard/page-performance", P.LEADS_VIEW],
  ["/dashboard/applications", P.APPLICATIONS_VIEW],

  // Administration
  ["/dashboard/users", P.USERS_MANAGE],
  ["/dashboard/roles", P.ROLES_MANAGE],
];

function matches(pathname: string, pattern: string): boolean {
  if (pathname === pattern) return true;
  const a = pattern.split("/");
  const b = pathname.split("/");
  if (a.length !== b.length) return false;
  return a.every((part, i) => (part.startsWith("[") && part.endsWith("]")) || part === b[i]);
}

/** Permission(s) required for a dashboard path, or null if any signed-in user may open it. */
export function requiredPermissionFor(pathname: string): Permission | readonly Permission[] | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  // Exact entries win over dynamic ones (e.g. "/dashboard/menus/header" listed before "[part]").
  const exact = ROUTE_ACCESS.find(([p]) => p === path);
  if (exact) return exact[1];
  const dynamic = ROUTE_ACCESS.find(([p]) => matches(path, p));
  return dynamic ? dynamic[1] : null;
}
