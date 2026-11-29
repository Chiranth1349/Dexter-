"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Bell, Building2, ChevronDown, CircleHelp, LayoutDashboard, Monitor, Shield, UserRound } from "lucide-react";
import { saveMyProfile, saveWorkspaceCurrency } from "@/app/(workspace)/settings/actions";
import { Dialog } from "@/components/dashboard/dialog";
import { useDashboardWorkspace } from "@/components/dashboard/workspace-shell";
import { ProfileAvatar, profilePhotoKey } from "@/components/settings/profile-avatar";
import { useWorkspaceCurrency } from "@/components/settings/workspace-currency";
import { CURRENCY_STORAGE_KEY, MANUAL_RATE_STORAGE_KEY, RATE_MODE_STORAGE_KEY, currencyLocale, isCurrency, manualRate, moneyFormatter } from "@/lib/settings/currency";
import { activityCategories, activityPreferenceKey, saveBrowserPreference, useBrowserPreference } from "@/lib/settings/browser-preferences";
import { createClient } from "@/lib/supabase/client";

type Feedback = { ok: boolean; message: string };
const sections = [
  ["profile", "My profile", UserRound], ["security", "Account security", Shield],
  ["appearance", "Appearance", Monitor], ["notifications", "Notifications", Bell],
  ["workspace", "Workspace settings", Building2], ["overview", "Workspace overview", LayoutDashboard],
  ["system", "System information", CircleHelp],
] as const;

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isDesktop() {
  return window.matchMedia("(min-width: 768px)").matches;
}

export function SettingsProfile({ lastSignIn, version, environment }: {
  lastSignIn: string | null; version: string; environment: string;
}) {
  const { identity } = useDashboardWorkspace();
  const { currency, mode, rate, stale } = useWorkspaceCurrency();
  const router = useRouter();
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  const [editing, setEditing] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<Feedback>();
  const [preferenceFeedback, setPreferenceFeedback] = useState<Feedback>();
  const [pending, setPending] = useState(false);
  const [selectedSection, setSelectedSection] = useState<(typeof sections)[number][0]>("profile");
  const profileBusy = useRef(false);
  const avatarKey = profilePhotoKey(identity.userId);
  const avatar = useBrowserPreference(avatarKey);
  const mutedKey = activityPreferenceKey(identity.userId);
  const muted = useBrowserPreference(mutedKey).split(",");
  const theme = useBrowserPreference("gridline-theme", "system");
  const sidebarKey = `gridline-sidebar:${identity.userId}`;
  const sidebar = useBrowserPreference(sidebarKey, "expanded");

  useEffect(() => {
    const syncSection = () => {
      const id = window.location.hash.replace(/^#settings-/, "");
      if (sections.some(([sectionId]) => sectionId === id)) {
        setSelectedSection(id as (typeof sections)[number][0]);
      }
    };
    syncSection();
    window.addEventListener("hashchange", syncSection);
    window.addEventListener("popstate", syncSection);
    return () => {
      window.removeEventListener("hashchange", syncSection);
      window.removeEventListener("popstate", syncSection);
    };
  }, []);

  function navigateSection(id: (typeof sections)[number][0]) {
    setSelectedSection(id);
    window.history.pushState(null, "", `#settings-${id}`);
  }

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileBusy.current) return;
    profileBusy.current = true;
    setPending(true);
    setProfileFeedback(undefined);
    const data = new FormData(event.currentTarget);
    try {
      const result = await saveMyProfile(String(data.get("name") ?? ""), String(data.get("phone") ?? ""));
      setProfileFeedback(result);
      if (result.ok) { setEditing(false); router.refresh(); }
    } catch {
      setProfileFeedback({ ok: false, message: "The save could not be confirmed. Refresh before trying again." });
    } finally {
      profileBusy.current = false;
      setPending(false);
    }
  }

  function savePreference(key: string, value: string, message: string) {
    const ok = saveBrowserPreference(key, value);
    setPreferenceFeedback({ ok, message: ok ? message : "This browser could not save the preference." });
    return ok;
  }

  function uploadAvatar(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 500_000) {
      setPreferenceFeedback({ ok: false, message: "Choose a PNG, JPEG or WebP image under 500 KB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") savePreference(avatarKey, reader.result, "Profile photo saved on this browser.");
    };
    reader.onerror = () => setPreferenceFeedback({ ok: false, message: "The image could not be read." });
    reader.readAsDataURL(file);
  }

  return <div className="app-page space-y-6">
    <header className="app-card overflow-hidden border-t-4 border-t-blue-600 p-5 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">Gridline Technologies workspace</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Settings &amp; Administration</h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-600">Manage your identity, account security and workspace preferences.</p>
    </header>
    <div className="grid min-w-0 items-start gap-3 md:gap-5 md:grid-cols-[14rem_minmax(0,1fr)]">
      {!desktop && <div className="settings-mobile-nav app-card min-w-0 p-2">
        <label htmlFor="mobile-settings-section" className="sr-only">Settings section</label>
        <div className="relative">
          <select id="mobile-settings-section" value={selectedSection} onChange={event => navigateSection(event.target.value as (typeof sections)[number][0])} className="min-h-12 w-full appearance-none rounded-lg bg-transparent py-2 pl-3 pr-11 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
            {sections.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-600" />
        </div>
      </div>}
      {desktop && <nav aria-label="Settings sections" className="settings-desktop-nav app-card sticky top-24 flex flex-col gap-1 p-2">
        {sections.map(([id, label, Icon]) => <a key={id} href={`#settings-${id}`} className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
          <Icon size={17} aria-hidden="true" />{label}
        </a>)}
      </nav>}
      <div className="min-w-0 space-y-0 md:space-y-5">
        <Panel id="profile" active={selectedSection === "profile"} title="My profile" description="Update the name and phone number used in your workspace.">
          <div className="flex flex-wrap items-center gap-4">
            <ProfileAvatar userId={identity.userId} initials={identity.initials} className="flex h-16 w-16 text-xl" />
            <div className="min-w-0 flex-1"><p className="break-words font-semibold text-slate-900">{identity.displayName}</p><p className="break-all text-sm text-slate-600">{identity.email ?? "Email unavailable"}</p></div>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium text-slate-700">Profile photo <span className="text-xs font-normal">(this browser)</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="mt-1 block w-full max-w-xs text-sm" onChange={event => { uploadAvatar(event.target.files?.[0]); event.target.value = ""; }} />
            </label>
            {avatar && <button type="button" className="app-button app-button-secondary" onClick={() => savePreference(avatarKey, "", "Profile photo removed.")}>Remove photo</button>}
          </div>
          <dl className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <Fact label="Account status" value={identity.isActive === null ? "Unavailable" : identity.isActive ? "Active" : "Inactive"} />
            <Fact label="Profile created" value={date(identity.createdAt)} />
            <Fact label="Full name" value={identity.fullName ?? "Not provided"} />
            <Fact label="Phone" value={identity.phone ?? "Not provided"} />
          </dl>
          {editing ? <form className="mt-5 space-y-4" onSubmit={updateProfile}>
            <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name"><input className="app-control p-2.5" name="name" required maxLength={120} defaultValue={identity.fullName ?? ""} autoComplete="name" /></Field>
              <Field label="Phone number"><input className="app-control p-2.5" name="phone" type="tel" maxLength={40} defaultValue={identity.phone ?? ""} autoComplete="tel" /></Field>
            </fieldset>
            <div className="flex flex-wrap gap-2"><button className="app-button app-button-primary" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button><button type="button" className="app-button app-button-secondary" disabled={pending} onClick={() => { setEditing(false); setProfileFeedback(undefined); }}>Cancel</button></div>
          </form> : <div className="mt-5 flex flex-wrap gap-2"><button type="button" className="app-button app-button-primary" onClick={() => { setEditing(true); setProfileFeedback(undefined); }}>Edit profile</button><a href="#settings-security" className="app-button app-button-secondary">Change password</a></div>}
          <FeedbackMessage feedback={profileFeedback} />
        </Panel>
        <Panel id="security" active={selectedSection === "security"} title="Account security" description="Manage your password and sign out of active sessions.">
          <Security lastSignIn={lastSignIn} />
        </Panel>
        <Panel id="appearance" active={selectedSection === "appearance"} title="Appearance" description="Choose how Gridline Technologies appears on this browser.">
          <fieldset className="grid gap-2 sm:grid-cols-3"><legend className="mb-2 text-sm font-semibold">Color theme</legend>
            {([["light", "Light"], ["dark", "AMOLED dark"], ["system", "System"]] as const).map(([value, label]) => <label key={value} className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 px-4 text-sm font-medium">
              <input type="radio" name="theme" checked={theme === value} onChange={() => {
                if (savePreference("gridline-theme", value, "Theme saved on this browser.")) window.dispatchEvent(new CustomEvent("gridline-theme-change", { detail: value }));
              }} />{label}
            </label>)}
          </fieldset>
          <fieldset className="mt-4 flex flex-wrap gap-4"><legend className="mb-2 text-sm font-semibold">Desktop sidebar</legend>
            {([["expanded", "Expanded"], ["compact", "Icons only"]] as const).map(([value, label]) => <label key={value} className="flex min-h-10 items-center gap-2 text-sm">
              <input type="radio" name="sidebar" checked={sidebar === value} onChange={() => savePreference(sidebarKey, value, "Sidebar preference saved on this browser.")} />{label}
            </label>)}
          </fieldset>
        </Panel>
        <Panel id="notifications" active={selectedSection === "notifications"} title="Notifications" description="Choose which record types appear in the workspace activity bell on this browser.">
          <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="sr-only">In-app activity categories</legend>
            {activityCategories.map(([value, label]) => <label key={value} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3 text-sm">
              <input type="checkbox" checked={!muted.includes(value)} onChange={event => {
                const next = new Set(muted.filter(Boolean));
                if (event.target.checked) next.delete(value); else next.add(value);
                savePreference(mutedKey, [...next].join(","), "Activity preferences saved on this browser.");
              }} />{label}
            </label>)}
          </fieldset>
          <p className="mt-3 text-sm text-slate-600">Email notifications are unavailable in this release.</p>
        </Panel>
        <Panel id="workspace" active={selectedSection === "workspace"} title="Workspace settings" description="Choose how Gridline Technologies labels and formats monetary amounts.">
          <CurrencySettings administrator={identity.roles.includes("Administrator")} />
          <p className="mt-4 text-sm text-slate-600">Workspace name, logo, date format, and time zone are fixed in this release.</p>
        </Panel>
        <Panel id="overview" active={selectedSection === "overview"} title="Workspace overview" description="Review the active configuration and your account preferences.">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label="Workspace name" value="Gridline Technologies" />
            <Fact label="Currency configuration" value={mode === "workspace" ? "Shared workspace preference" : mode === "browser" ? "This browser" : "INR fallback while configuration is unavailable"} />
            <Fact label="Selected currency" value={`${currency} · ${moneyFormatter(currency, rate)(1234567.89)}`} />
            <Fact label="Currency locale" value={currencyLocale(currency)} />
            <Fact label="USD/INR rate" value={rate ? `${rate.rate.toFixed(2)} INR per USD, updated ${rate.date}${stale ? " (cached, stale)" : ""}` : "Unavailable"} />
            <Fact label="Date format" value="App defaults · no workspace override" />
            <Fact label="Current account" value={identity.displayName} />
            <Fact label="Assigned roles" value={identity.roleLabel} />
            <Fact label="Appearance" value={`${theme === "dark" ? "AMOLED dark" : theme === "light" ? "Light" : "System"} · ${sidebar === "compact" ? "Icons only" : "Expanded sidebar"}`} />
            <Fact label="Activity notifications" value={activityCategories.filter(([key]) => !muted.includes(key)).map(([, label]) => label).join(", ") || "All categories muted"} />
          </dl>
        </Panel>
        <Panel id="system" active={selectedSection === "system"} title="System information" description="Installation and account details for troubleshooting.">
          <dl className="grid gap-4 sm:grid-cols-2"><Fact label="Application" value="Gridline Technologies — Infra Partner" /><Fact label="Version" value={version} /><Fact label="Environment" value={environment} /><Fact label="Current roles" value={identity.roleLabel} /></dl>
          <p className="mt-4 text-sm text-slate-600">For account access or workspace configuration help, contact your Gridline Technologies administrator.</p>
        </Panel>
        <div className="sticky bottom-2 z-10" aria-label="Browser preference feedback"><FeedbackMessage feedback={preferenceFeedback} /></div>
      </div>
    </div>
  </div>;
}

function Panel({ id, active, title, description, children }: { id: string; active: boolean; title: string; description: string; children: ReactNode }) {
  return <section id={`settings-${id}`} aria-labelledby={`settings-${id}-heading`} className={`app-card min-w-0 scroll-mt-24 p-5 sm:p-6 ${active ? "block" : "hidden md:block"}`}>
    <h2 id={`settings-${id}-heading`} className="text-lg font-semibold text-slate-900">{title}</h2>
    <p className="mb-5 mt-1 text-sm text-slate-600">{description}</p>
    {children}
  </section>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-semibold text-slate-700">{label}{children}</label>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-900">{value}</dd></div>;
}

function FeedbackMessage({ feedback }: { feedback?: Feedback }) {
  return feedback ? <p role={feedback.ok ? "status" : "alert"} className={`app-feedback mt-3 ${feedback.ok ? "app-feedback-success" : "app-feedback-error"}`}>{feedback.message}</p> : null;
}

function date(value: string | null) {
  if (!value) return "Unavailable";
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "Unavailable" : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

function CurrencySettings({ administrator }: { administrator: boolean }) {
  const router = useRouter();
  const { currency, mode, rate, rateMode, refreshStatus } = useWorkspaceCurrency();
  const [manualInput, setManualInput] = useState("");
  const [rateFeedback, setRateFeedback] = useState<Feedback>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const request = useRef(false);
  const canEdit = mode === "browser" || (mode === "workspace" && administrator);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || request.current) return;
    const value = new FormData(event.currentTarget).get("currency");
    if (!isCurrency(value)) return;
    if (mode === "browser") {
      const ok = saveBrowserPreference(CURRENCY_STORAGE_KEY, value);
      setFeedback({ ok, message: ok ? "Currency saved for this browser." : "This browser could not save the currency." });
      return;
    }
    request.current = true;
    setBusy(true);
    try {
      const result = await saveWorkspaceCurrency(value);
      setFeedback(result);
      if (result.ok) router.refresh();
    } catch {
      setFeedback({ ok: false, message: "The save could not be confirmed. Refresh before retrying." });
    } finally {
      request.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-5"><form onSubmit={save} className="space-y-3">
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Display currency"><select key={currency} name="currency" defaultValue={currency} disabled={!canEdit || busy} className="app-control min-w-48 p-2.5">
        <option value="INR">INR (₹) — Indian Rupee</option>
        <option value="USD">USD ($) — US Dollar</option>
      </select></Field>
      {canEdit && <button disabled={busy} className="app-button app-button-primary">{busy ? "Saving…" : "Save currency"}</button>}
    </div>
    <p className="text-sm text-slate-600">
      {mode === "browser" ? "Saved on this browser. Shared persistence requires the workspace currency migration."
        : mode === "unavailable" ? "Workspace configuration could not be loaded. INR is shown until access is restored."
        : administrator ? "This preference applies to everyone in the workspace." : "A workspace Administrator manages this preference."}
    </p>
    <p className="text-sm text-slate-600">USD display converts INR amounts using the shown rate. Recorded database amounts stay the same.</p>
    <FeedbackMessage feedback={feedback} />
  </form>
    <section className="space-y-3 border-t border-slate-200 pt-4" aria-label="Exchange rate management">
      <Field label="Exchange rate mode"><select className="app-control max-w-xs p-2.5" value={rateMode} onChange={event => {
        saveBrowserPreference(RATE_MODE_STORAGE_KEY, event.target.value);
        setRateFeedback(undefined);
      }}><option value="automatic">Automatic</option><option value="manual">Manual</option></select></Field>
      {rateMode === "manual" && <form onSubmit={event => {
        event.preventDefault();
        const next = manualRate(manualInput);
        if (!next) { setRateFeedback({ ok: false, message: "Enter a positive USD to INR rate with up to two decimal places." }); return; }
        const ok = saveBrowserPreference(MANUAL_RATE_STORAGE_KEY, JSON.stringify(next));
        setRateFeedback({ ok, message: ok ? "Manual rate saved on this browser." : "The manual rate could not be saved." });
      }} className="flex flex-wrap items-end gap-3"><Field label="1 USD = ___ INR"><input className="app-control max-w-xs p-2.5" type="number" min="0.01" step="0.01" value={manualInput} onChange={event => setManualInput(event.target.value)} placeholder={rate?.source === "Manual" ? rate.rate.toFixed(2) : "86.50"} /></Field><button className="app-button app-button-primary">Save rate</button></form>}
      <p role="status" className="text-sm text-slate-600">{rate ? `1 USD = ${rate.rate.toFixed(2)} INR. Observation date ${rate.date}. ${rate.source === "Manual" ? "Manual rate" : refreshStatus === "stale" ? "Cached automatic rate, refresh failed" : refreshStatus === "refreshing" ? "Checking for a newer rate" : "Automatic rate current"}. Saved ${new Date(rate.fetchedAt).toLocaleString()}.` : "Rate unavailable. USD conversion will wait for a saved manual or automatic rate."}</p>
      <FeedbackMessage feedback={rateFeedback} />
    </section>
  </div>;
}

function Security({ lastSignIn }: { lastSignIn: string | null }) {
  const [dialog, setDialog] = useState<"password" | "local" | "global" | null>(null);
  const [feedback, setFeedback] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const request = useRef(false);

  function open(value: typeof dialog) {
    setFeedback(undefined);
    setDialog(value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || request.current) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("newPassword") ?? "");
    const currentPassword = String(data.get("currentPassword") ?? "");
    if (dialog === "password" &&
        (!currentPassword || password.length < 8 || password === currentPassword || password !== data.get("confirmation"))) {
      setFeedback({ ok: false, message: "Enter your current password and a different new password of at least eight characters. Confirm the new password exactly." });
      return;
    }
    request.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const auth = createClient().auth;
      if (dialog === "password") {
        const { error } = await auth.updateUser({ current_password: currentPassword, password });
        if (error) {
          setFeedback({ ok: false, message: "Password change was declined. Verify your current password and use a new password that meets your workspace policy." });
          return;
        }
        setDialog(null);
        setFeedback({ ok: true, message: "Password updated." });
      } else {
        const { error } = await auth.signOut({ scope: dialog });
        if (error) throw error;
        window.location.replace("/login");
      }
    } catch {
      setFeedback({ ok: false, message: "The security request could not be confirmed. Check your connection and try again." });
    } finally {
      request.current = false;
      setBusy(false);
    }
  }

  return <>
    <dl className="grid gap-4 sm:grid-cols-2"><Fact label="Most recent sign-in" value={date(lastSignIn)} /><Fact label="Authentication" value="Email and password" /></dl>
    <p className="mt-3 text-sm text-slate-600">Session inventory and MFA management are unavailable here. Signing out everywhere revokes refresh sessions. Existing access can last until its token expires.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" className="app-button app-button-primary" onClick={() => open("password")}>Change password</button>
      <button type="button" className="app-button app-button-secondary" onClick={() => open("local")}>Sign out here</button>
      <button type="button" className="app-button app-button-secondary" onClick={() => open("global")}>Sign out everywhere</button>
    </div>
    {!dialog && <FeedbackMessage feedback={feedback} />}
    {dialog && <Dialog title={dialog === "password" ? "Change password" : dialog === "global" ? "Sign out everywhere?" : "Sign out here?"} onClose={() => { if (!request.current) open(null); }}>
      <form className="space-y-4" onSubmit={submit}>
        {dialog === "password" ? <fieldset disabled={busy} className="space-y-3">
          <Field label="Current password"><input className="app-control p-2.5" type="password" name="currentPassword" autoComplete="current-password" required /></Field>
          <Field label="New password"><input className="app-control p-2.5" type="password" name="newPassword" autoComplete="new-password" required minLength={8} /></Field>
          <Field label="Confirm new password"><input className="app-control p-2.5" type="password" name="confirmation" autoComplete="new-password" required minLength={8} /></Field>
        </fieldset> : <p className="text-sm text-slate-600">{dialog === "global" ? "You will need to sign in again on every device." : "You will need to sign in again on this browser."}</p>}
        <FeedbackMessage feedback={feedback} />
        <div className="app-form-actions"><button type="button" className="app-button app-button-secondary" disabled={busy} onClick={() => open(null)}>Cancel</button><button className="app-button app-button-primary" disabled={busy}>{busy ? "Working…" : dialog === "password" ? "Update password" : "Confirm sign out"}</button></div>
      </form>
    </Dialog>}
  </>;
}
