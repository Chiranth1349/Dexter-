export function normalizeProfile(fullName: unknown, phone: unknown) {
  if (typeof fullName !== "string" || typeof phone !== "string") return null;
  const full_name = fullName.trim();
  const telephone = phone.trim();
  if (!full_name || full_name.length > 120 || telephone.length > 40 ||
      (telephone && (!/^[+\d() .-]+$/.test(telephone) || !/\d/.test(telephone)))) return null;
  return { full_name, phone: telephone || null };
}
