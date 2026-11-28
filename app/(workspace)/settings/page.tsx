import { connection } from "next/server";
import { SettingsProfile } from "@/components/settings/settings-profile";
import { requireRouteAccess } from "@/lib/auth/server";
import { version } from "../../../package.json";

export const instant = false;

export default async function SettingsPage() {
  await connection();
  const { user } = await requireRouteAccess("/settings");
  return <SettingsProfile lastSignIn={user.last_sign_in_at ?? null} version={version}
    environment={process.env.NODE_ENV === "development" ? "Development" : "Production build"} />;
}
