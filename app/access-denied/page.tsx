import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { CompanyBrand } from "@/components/brand/company-brand";

type AccessDeniedParams = Promise<{ reason?: string }>;

async function AccessDeniedMessage({ searchParams }: { searchParams: AccessDeniedParams }) {
  return (await searchParams).reason === "release-deferred"
    ? "This module is unavailable in the core release."
    : "This account may be inactive, missing its profile or role assignment, or not authorized for this page. Contact a Gridline Technologies administrator if you believe this is a mistake.";
}

export default function AccessDeniedPage({ searchParams }: { searchParams: AccessDeniedParams }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <CompanyBrand className="mb-6" />
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Gridline Technologies account access</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Workspace access is unavailable</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          <Suspense fallback="Workspace access is unavailable."><AccessDeniedMessage searchParams={searchParams} /></Suspense>
        </p>
        <SignOutButton />
      </section>
    </main>
  );
}
