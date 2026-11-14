import type { ReactNode } from "react";
import { connection } from "next/server";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import type { DashboardIdentity } from "@/components/dashboard/types";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let profile: {
    full_name: string | null;
    email: string | null;
    phone: string | null;
    is_active: boolean | null;
    created_at: string | null;
  } | null = null;
  let roleRows: { role: string }[] = [];
  let profileAvailable = true;
  let rolesAvailable = true;

  if (user) {
    const [profileResult, rolesResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name,email,phone,is_active,created_at")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id),
    ]);

    profile = profileResult.data;
    roleRows = rolesResult.data ?? [];
    profileAvailable = !profileResult.error && Boolean(profileResult.data);
    rolesAvailable = !rolesResult.error;
  } else {
    profileAvailable = false;
    rolesAvailable = false;
  }

  const roles = roleRows.map(({ role }) => role).filter(Boolean);
  const displayName = profile?.full_name?.trim() || user?.email || "User";
  const nameParts = displayName.trim().split(/\s+/).filter(Boolean);
  const identity: DashboardIdentity = {
    displayName,
    initials: nameParts.length > 1
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
      : (nameParts[0]?.slice(0, 2) || "U").toUpperCase(),
    roleLabel: !user
      ? "Identity unavailable"
      : !rolesAvailable
        ? "Roles unavailable"
        : roles.length > 0
          ? roles.join(", ")
          : "No role assigned",
    fullName: profile?.full_name?.trim() || null,
    email: profile?.email?.trim() || user?.email || null,
    phone: profile?.phone ?? null,
    isActive: profile?.is_active ?? null,
    createdAt: profile?.created_at ?? null,
    roles,
    profileAvailable,
    rolesAvailable,
  };

  return <WorkspaceShell identity={identity}>{children}</WorkspaceShell>;
}
