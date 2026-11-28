"use server";

import { requireServerPermission } from "@/lib/auth/server";
import { isAppRole } from "@/lib/auth/permissions";
import { normalizeProfile } from "@/lib/settings/profile";
import { isCurrency } from "@/lib/settings/currency";

export async function saveMyProfile(name: string, phone: string) {
  const fields = normalizeProfile(name, phone);
  if (!fields) return { ok: false, message: "Enter a name of 1–120 characters and a valid phone number, or leave the phone blank." };
  try {
    const { user, roles, supabase } = await requireServerPermission("profiles:read_own");
    const result = await supabase.rpc("update_my_profile", {
      p_full_name: fields.full_name, p_phone: fields.phone,
    });
    if (!result.error && result.data === true) return { ok: true, message: "Profile saved." };
    if (result.error && ["PGRST202", "42883"].includes(result.error.code)) {
      if (!roles.includes("Administrator")) {
        return { ok: false, message: "Self-service profile editing needs a database update. Ask a workspace administrator for help." };
      }
      const fallback = await supabase.from("profiles").update(fields)
        .eq("id", user.id).eq("is_active", true).select("id").maybeSingle();
      if (!fallback.error && fallback.data) return { ok: true, message: "Profile saved." };
    }
    return { ok: false, message: "Your profile could not be saved. Please try again." };
  } catch {
    return { ok: false, message: "Your profile could not be saved. Check your session and try again." };
  }
}

export async function changeMemberRole(userId: string, role: string, operation: "add" | "remove") {
  if (typeof userId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(userId) ||
      !isAppRole(role) || role === "Administrator" || !["add", "remove"].includes(operation)) {
    return { ok: false, message: "Choose a supported team role." };
  }
  try {
    const { user, supabase } = await requireServerPermission("user_roles:manage");
    if (user.id.toLowerCase() === userId.toLowerCase()) return { ok: false, message: "You cannot change your own role assignments." };
    if (operation === "add") {
      const result = await supabase.from("user_roles").insert({ user_id: userId, role });
      if (result.error?.code === "23505") return { ok: false, message: "This role is already assigned." };
      if (result.error) return { ok: false, message: "The role could not be assigned." };
    } else {
      const result = await supabase.from("user_roles").delete().eq("user_id", userId)
        .eq("role", role).select("id").maybeSingle();
      if (result.error || !result.data) return { ok: false, message: "The role could not be removed or is already absent." };
    }
    return { ok: true, message: operation === "add" ? "Role assigned." : "Role removed." };
  } catch {
    return { ok: false, message: "You are not authorized to change this assignment, or the request failed." };
  }
}

export async function saveWorkspaceCurrency(currency: string) {
  if (!isCurrency(currency)) return { ok: false, message: "Choose INR or USD." };
  try {
    const { supabase } = await requireServerPermission("profiles:manage");
    const result = await supabase.from("workspace_preferences").update({ currency })
      .eq("id", 1).select("currency").maybeSingle();
    if (!result.error && result.data?.currency === currency) return { ok: true, message: "Workspace currency saved." };
  } catch {
    return { ok: false, message: "Workspace currency could not be saved. Check your access and try again." };
  }
  return { ok: false, message: "Workspace currency could not be saved. Check workspace setup and try again." };
}
