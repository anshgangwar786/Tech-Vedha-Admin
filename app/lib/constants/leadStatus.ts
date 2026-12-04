/**
 * Lead pipeline stages, in order. Must match `enum LeadStatus` in prisma/schema.prisma.
 * Job applications share the same column but use only APPLICATION_STATUSES.
 */
export const LEAD_STATUSES = [
  "new",
  "not_answered",
  "call_answered",
  "potential",
  "won",
  "lost",
  "service_not_providing",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Retired: still in the DB enum so old leads keep their label, but no longer offered as a choice. */
const RETIRED_STATUSES: readonly LeadStatus[] = ["service_not_providing"];

/** Statuses offered in dropdowns. Pass the lead's current status so a retired one it already has still shows. */
export const leadStatusChoices = (current?: string): LeadStatus[] =>
  LEAD_STATUSES.filter((s) => !RETIRED_STATUSES.includes(s) || s === current);

/** Final outcomes: a divider separates them from the working stages in dropdowns. */
export const LEAD_OUTCOMES: readonly LeadStatus[] = ["won", "lost", "service_not_providing"];

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "New",
  not_answered: "Not Answered",
  call_answered: "Call Answered",
  potential: "Potential",
  won: "Deal Won",
  lost: "Deal Lost",
  service_not_providing: "Service Not Providing",
};

/** Outlined pill classes for each status. */
export const LEAD_STATUS_CLASS: Record<LeadStatus, string> = {
  new: "border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
  not_answered: "border bg-muted text-muted-foreground",
  call_answered: "border border-yellow-500/30 bg-yellow-500/10 text-yellow-700 dark:text-yellow-400",
  potential: "border border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400",
  won: "border border-brand/30 bg-brand/10 text-brand-link",
  lost: "border border-destructive/30 bg-destructive/10 text-destructive",
  service_not_providing: "border border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400",
};

/** Solid fills for the dashboard pipeline bar. */
export const LEAD_STATUS_FILL: Record<LeadStatus, string> = {
  new: "bg-blue-500",
  not_answered: "bg-muted-foreground/40",
  call_answered: "bg-yellow-500",
  potential: "bg-orange-500",
  won: "bg-success",
  lost: "bg-destructive/60",
  service_not_providing: "bg-violet-500",
};

/** Job applications keep a short hiring flow on the same column. */
export const APPLICATION_STATUSES = ["new", "call_answered", "won", "lost"] as const satisfies readonly LeadStatus[];

export const APPLICATION_STATUS_LABEL: Partial<Record<LeadStatus, string>> = {
  new: "New",
  call_answered: "Contacted",
  won: "Hired",
  lost: "Rejected",
};

export const isLeadStatus = (value: unknown): value is LeadStatus =>
  typeof value === "string" && (LEAD_STATUSES as readonly string[]).includes(value);
