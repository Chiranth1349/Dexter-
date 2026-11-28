export type DashboardProject = {
  id: string;
  name: string;
  client: string;
  status: string;
  startDate: string | null;
  description?: string;
  location?: string;
};

export type DashboardMetric = {
  available: boolean;
  error: boolean;
  value: number | null;
};

export type DashboardChartDatum = { name: string; value: number };

export type DashboardTask = {
  id: string;
  title: string;
  status: string | null;
  dueDate: string;
  projectName: string | null;
};

export type DashboardActivity = {
  id: string;
  title: string;
  detail: string;
  occurredAt: string;
};

export type DashboardData = {
  customers: DashboardMetric;
  projects: {
    available: boolean;
    total: DashboardMetric;
    ongoing: DashboardMetric;
    completed: DashboardMetric;
    statusDistribution: DashboardChartDatum[];
    statusError: boolean;
    recent: DashboardProject[];
    recentError: boolean;
    customerLookupError: boolean;
  };
  tasks: {
    available: boolean;
    error: boolean;
    pending: DashboardMetric;
    overdue: DashboardMetric;
    statusDistribution: DashboardChartDatum[];
    upcoming: DashboardTask[];
    overdueItems: DashboardTask[];
    projectLookupError: boolean;
  };
  expenses: {
    available: boolean;
    error: boolean;
    count: DashboardMetric;
    total: DashboardMetric;
    categoryBreakdown: DashboardChartDatum[];
  };
  activity: {
    available: boolean;
    error: boolean;
    items: DashboardActivity[];
  };
  performance: {
    error: boolean;
    months: { month: string; projects: number; expenses: number }[];
  };
};

export type DashboardIdentity = {
  userId: string;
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
