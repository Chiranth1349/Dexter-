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
    "sales_opportunities:read", "sales_opportunities:create", "sales_opportunities:update", "sales_opportunities:delete",
    "quotations:read", "quotations:create", "quotations:update", "quotations:delete",
    "profiles:read_own", "user_roles:read_own",
  ]),
  "Project Manager": new Set([
    "customers:read", "customers:create", "customers:update", "customers:delete",
    "projects:read", "projects:create", "projects:update", "projects:delete",
    "project_members:read", "project_members:create", "project_members:update", "project_members:delete",
    "tasks:read", "tasks:create", "tasks:update", "tasks:delete",
    "expenses:read",
    "site_visits:read", "site_visits:create", "site_visits:update", "site_visits:delete",
    "profiles:read_own", "user_roles:read_own",
  ]),
  "Accounts / Finance": new Set([
    "expenses:read", "expenses:create", "expenses:update", "expenses:delete",
    "profiles:read_own", "user_roles:read_own",
  ]),
  "Field Staff": new Set([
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
  "/finance": ["Administrator", "Accounts / Finance"],
  "/sales-quotations": ["Administrator", "Sales Executive"],
  // Non-admin access remains unassigned until the corresponding RLS design is approved.
  "/tenders": ["Administrator"],
  "/materials": ["Administrator"],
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
  return ["/sales-quotations", "/tenders", "/materials", "/reports"].includes(pathname);
}

export function isDeferredReleasePermission(permission: AppPermission): boolean {
  return /^(sales_opportunities|quotations|tenders|materials|stock_movements|reports):/.test(permission);
}
