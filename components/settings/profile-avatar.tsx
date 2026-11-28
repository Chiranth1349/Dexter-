"use client";

import Image from "next/image";
import { useBrowserPreference } from "@/lib/settings/browser-preferences";

export function profilePhotoKey(userId: string) {
  return `gridline-profile-photo:${userId}`;
}

export function ProfileAvatar({ userId, initials, className }: {
  userId: string; initials: string; className: string;
}) {
  const photo = useBrowserPreference(profilePhotoKey(userId));
  return <span aria-hidden="true" className={`relative shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 font-bold text-blue-700 ${className}`}>
    {/^(data:image\/(png|jpeg|webp);base64,)/.test(photo)
      ? <Image src={photo} alt="" fill unoptimized className="object-cover" />
      : initials}
  </span>;
}
