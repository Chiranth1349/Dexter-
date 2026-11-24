import { connection } from "next/server";
import { SettingsProfile } from "@/components/settings/settings-profile";
import { requireRouteAccess } from "@/lib/auth/server";

export const instant = false;

export default async function SettingsPage() {
  await connection();
  await requireRouteAccess("/settings");
  return <SettingsProfile />;
}
