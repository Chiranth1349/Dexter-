import type { ReactNode } from "react";
import { connection } from "next/server";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import type { DashboardIdentity } from "@/components/dashboard/types";
import { requireActiveUser } from "@/lib/auth/server";

export const instant = false;

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await connection();
  const { user, profile, roles } = await requireActiveUser();
  const displayName = profile?.full_name?.trim() || user?.email || "User";
  const nameParts = displayName.trim().split(/\s+/).filter(Boolean);
  const identity: DashboardIdentity = {
    displayName,
    initials: nameParts.length > 1
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
      : (nameParts[0]?.slice(0, 2) || "U").toUpperCase(),
    roleLabel: roles.length > 0 ? roles.join(", ") : "No role assigned",
    fullName: profile?.full_name?.trim() || null,
    email: profile?.email?.trim() || user?.email || null,
    phone: profile?.phone ?? null,
    isActive: profile?.is_active ?? null,
    createdAt: profile?.created_at ?? null,
    roles,
    profileAvailable: true,
    rolesAvailable: true,
  };

  return <WorkspaceShell identity={identity}>{children}</WorkspaceShell>;
}
