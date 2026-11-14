export type DashboardProject = {
  id: string;
  name: string;
  client: string;
  progress?: number;
  status: string;
  location?: string;
  startDate?: string;
  description?: string;
  source?: "database" | "temporary" | "sample";
};

export type DashboardData = {
  customerCount: number | null;
  customerCountError: boolean;
  projectCount: number | null;
  projectCountError: boolean;
  recentProjects: DashboardProject[];
  recentProjectsError: boolean;
  customerLookupError: boolean;
};

export type DashboardActivity = {
  title: string;
  detail: string;
  time: string;
};

export type DashboardIdentity = {
  displayName: string;
  initials: string;
  roleLabel: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean | null;
  createdAt: string | null;
  roles: string[];
  profileAvailable: boolean;
  rolesAvailable: boolean;
};

export type SearchSelection =
  | { type: "project"; project: DashboardProject }
  | { type: "customer"; customerName: string };
