export const APP_ROLES = [
  "Administrator",
  "Sales Executive",
  "Project Manager",
  "Accounts / Finance",
  "Field Staff",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export const APP_PERMISSIONS = [
  "customers:read", "customers:create", "customers:update", "customers:delete",
  "projects:read", "projects:create", "projects:update", "projects:delete",
  "project_members:read", "project_members:create", "project_members:update", "project_members:delete",
  "tasks:read", "tasks:create", "tasks:update", "tasks:delete",
  "expenses:read", "expenses:create", "expenses:update", "expenses:delete",
  "site_visits:read", "site_visits:create", "site_visits:update", "site_visits:delete",
  "sales_opportunities:read", "sales_opportunities:create", "sales_opportunities:update", "sales_opportunities:delete",
  "quotations:read", "quotations:create", "quotations:update", "quotations:delete",
  "tenders:read", "tenders:create", "tenders:update", "tenders:delete",
  "materials:read", "materials:create", "materials:update", "materials:delete", "stock_movements:create",
  "inventory:warehouse", "inventory:supplier", "inventory:purchase", "inventory:request",
  "inventory:review", "inventory:issue", "inventory:transfer", "inventory:consume",
  "inventory:return_request", "inventory:return_confirm", "inventory:return_cancel", "inventory:adjust",
  "reports:read", "reports:export",
  "profiles:read_own", "profiles:manage",
  "user_roles:read_own", "user_roles:manage",
] as const;

export type AppPermission = (typeof APP_PERMISSIONS)[number];

const permissionsByRole: Record<AppRole, ReadonlySet<AppPermission>> = {
  Administrator: new Set(APP_PERMISSIONS),
  "Sales Executive": new Set([
    "customers:read", "customers:create", "customers:update", "customers:delete",
    "projects:read", "project_members:read", "tasks:read",
    "sales_opportunities:read", "sales_opportunities:create", "sales_opportunities:update",
    "quotations:read", "quotations:create", "quotations:update", "quotations:delete",
    "tenders:read", "tenders:create", "tenders:update", "tenders:delete",
    "profiles:read_own", "user_roles:read_own",
  ]),
  "Project Manager": new Set([
    "customers:read",
    "projects:read", "projects:create", "projects:update",
    "project_members:read",
    "tasks:read", "tasks:create", "tasks:update", "tasks:delete",
    "expenses:read",
    "materials:read", "inventory:review",
    "site_visits:read",
    "profiles:read_own", "user_roles:read_own",
  ]),
  "Accounts / Finance": new Set([
    "materials:read", "inventory:warehouse", "inventory:supplier", "inventory:purchase",
    "inventory:issue", "inventory:transfer", "inventory:return_confirm", "inventory:return_cancel",
    "expenses:read", "expenses:create", "expenses:update", "expenses:delete",
    "profiles:read_own", "user_roles:read_own",
  ]),
  "Field Staff": new Set([
    "materials:read", "inventory:request", "inventory:consume", "inventory:return_request", "inventory:return_cancel",
    "projects:read", "project_members:read", "tasks:read",
    "expenses:read", "expenses:create",
    "site_visits:read", "site_visits:create", "site_visits:update",
    "profiles:read_own", "user_roles:read_own",
  ]),
};

const rolesByRoute: Record<string, readonly AppRole[]> = {
  "/": APP_ROLES,
  "/settings": APP_ROLES,
  "/customers": ["Administrator", "Sales Executive", "Project Manager"],
  "/projects": ["Administrator", "Sales Executive", "Project Manager", "Field Staff"],
  "/project-360": ["Administrator", "Sales Executive", "Project Manager", "Field Staff"],
  "/finance": ["Administrator", "Accounts / Finance", "Field Staff"],
  "/sales-opportunities": ["Administrator", "Sales Executive"],
  "/sales-quotations": ["Administrator", "Sales Executive"],
  "/tenders": ["Administrator", "Sales Executive"],
  // Non-admin access remains unassigned for the remaining deferred routes.
  "/materials": ["Administrator", "Accounts / Finance", "Project Manager", "Field Staff"],
  "/reports": ["Administrator"],
};

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value);
}

export function isActiveProfile(profile: { is_active: boolean | null } | null): boolean {
  return profile?.is_active === true;
}

export function hasPermission(roles: readonly string[], permission: AppPermission): boolean {
  return roles.some((role) => isAppRole(role) && permissionsByRole[role].has(permission));
}

export function canReadAllCustomers(roles: readonly string[]): boolean {
  return roles.some((role) => role === "Administrator" || role === "Project Manager");
}

export function canReadAllProjects(roles: readonly string[]): boolean {
  return roles.some((role) =>
    role === "Administrator" || role === "Project Manager" || role === "Sales Executive");
}

export function needsProjectMembershipScope(roles: readonly string[]): boolean {
  if (canReadAllProjects(roles)) return false;
  const readsProjectScopedRows = hasPermission(roles, "projects:read")
    || hasPermission(roles, "tasks:read")
    || hasPermission(roles, "site_visits:read");
  const financeCanReadExpensesAcrossProjects = roles.includes("Accounts / Finance");
  const expensesNeedProjectScope = hasPermission(roles, "expenses:read") && !financeCanReadExpensesAcrossProjects;
  return readsProjectScopedRows || expensesNeedProjectScope;
}

export function canAccessRoute(roles: readonly string[], pathname: string): boolean {
  const allowedRoles = rolesByRoute[pathname];
  return Boolean(allowedRoles && roles.some((role) => allowedRoles.includes(role as AppRole)));
}

/** Core handover excludes modules whose database contracts are still unverified. */
export function isDeferredReleaseRoute(pathname: string): boolean {
  if (pathname === "/sales-opportunities") return !salesOpportunitiesEnabled();
  if (pathname === "/tenders") return !tendersEnabled();
  if (pathname === "/materials") return !inventoryEnabled();
  if (pathname === "/sales-quotations") return !quotationsEnabled();
  if (pathname === "/reports") return !reportsEnabled();
  return false;
}

export function isDeferredReleasePermission(permission: AppPermission): boolean {
  if (permission.startsWith("sales_opportunities:")) return !salesOpportunitiesEnabled();
  if (permission.startsWith("tenders:")) return !tendersEnabled();
  if (/^(materials|inventory):/.test(permission)) return !inventoryEnabled();
  if (permission.startsWith("quotations:")) return !quotationsEnabled();
  if (permission.startsWith("reports:")) return !reportsEnabled();
  return permission.startsWith("stock_movements:");
}

function salesOpportunitiesEnabled(): boolean {
  return process.env.NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED === "true";
}

function tendersEnabled(): boolean {
  return process.env.NEXT_PUBLIC_TENDERS_ENABLED === "true";
}

function inventoryEnabled(): boolean {
  return process.env.NEXT_PUBLIC_INVENTORY_ENABLED === "true";
}

function quotationsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_QUOTATIONS_ENABLED === "true";
}

function reportsEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return process.env.NEXT_PUBLIC_REPORTS_RELEASE_ENABLED === "true";
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED === "true";
}
