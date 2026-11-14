import type { DashboardActivity, DashboardProject } from "./types";

export const sampleProjects: DashboardProject[] = [
  { id: "sample-1", name: "Commercial Building \u2013 HSR", client: "ABC Constructions", progress: 75, status: "Ongoing" },
  { id: "sample-2", name: "Electrical Infrastructure", client: "Metro Developers", progress: 48, status: "Ongoing" },
  { id: "sample-3", name: "Industrial Power Installation", client: "XYZ Industries", progress: 90, status: "Near completion" },
  { id: "sample-4", name: "Office Renovation", client: "Global Solutions", progress: 25, status: "Planning" },
];

export const sampleActivities: DashboardActivity[] = [
  { title: "Project status updated", detail: "Commercial Building \u2013 HSR", time: "10 minutes ago" },
  { title: "New customer added", detail: "ABC Constructions", time: "1 hour ago" },
  { title: "Quotation prepared", detail: "QT-2026-014", time: "3 hours ago" },
  { title: "Site visit report submitted", detail: "Electrical Infrastructure", time: "Yesterday" },
];
