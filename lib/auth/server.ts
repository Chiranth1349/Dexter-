import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { canAccessRoute, hasPermission, isActiveProfile, isAppRole, isDeferredReleasePermission, isDeferredReleaseRoute, type AppPermission, type AppRole } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

type Profile = {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  is_active: boolean | null;
  created_at: string | null;
};

type AuthorizationContext = {
  user: User;
  profile: Profile;
  roles: AppRole[];
  supabase: ServerSupabase;
};

type AuthorizationLookup =
  | { status: "unauthenticated" }
  | { status: "profile_unavailable" | "missing_profile" | "inactive" | "roles_unavailable" }
  | { status: "active"; context: AuthorizationContext };

const loadAuthorization = cache(async (): Promise<AuthorizationLookup> => {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { status: "unauthenticated" };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name,email,phone,is_active,created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) return { status: "profile_unavailable" };
  if (!profile) return { status: "missing_profile" };
  if (!isActiveProfile(profile)) return { status: "inactive" };

  const { data: roleRows, error: rolesError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (rolesError) return { status: "roles_unavailable" };

  const roles = Array.from(new Set((roleRows ?? [])
    .map(({ role }) => role)
    .filter((role): role is AppRole => typeof role === "string" && isAppRole(role))));

  return {
    status: "active",
    context: { user, profile, roles, supabase },
  };
});

export async function requireActiveUser(): Promise<AuthorizationContext> {
  const lookup = await loadAuthorization();
  if (lookup.status === "active") return lookup.context;
  if (lookup.status === "unauthenticated") redirect("/login");
  redirect(`/access-denied?reason=${lookup.status}`);
}

export async function requireRouteAccess(pathname: string): Promise<AuthorizationContext> {
  const context = await requireActiveUser();
  if (isDeferredReleaseRoute(pathname)) redirect("/access-denied?reason=release-deferred");
  if (!canAccessRoute(context.roles, pathname)) {
    redirect("/access-denied?reason=unauthorized");
  }
  return context;
}

export class AuthorizationError extends Error {
  constructor(public readonly status: 401 | 403) {
    super(status === 401 ? "Authentication required" : "Not authorized");
    this.name = "AuthorizationError";
  }
}

export async function requireServerPermission(permission: AppPermission): Promise<AuthorizationContext> {
  const lookup = await loadAuthorization();
  if (lookup.status !== "active") {
    throw new AuthorizationError(lookup.status === "unauthenticated" ? 401 : 403);
  }
  if (isDeferredReleasePermission(permission) || !hasPermission(lookup.context.roles, permission)) {
    throw new AuthorizationError(403);
  }
  return lookup.context;
}
