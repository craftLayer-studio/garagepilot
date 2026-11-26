/**
 * Job card stages, in order. A job moves forward one stage at a time, may skip "washing",
 * and may step back from repair to approval when extra work is found.
 */
export const JOB_STAGES = [
  "checked_in",
  "inspection",
  "awaiting_approval",
  "in_repair",
  "washing",
  "ready",
  "delivered",
] as const;
export type JobStage = (typeof JOB_STAGES)[number];

export const STAGE_LABELS: Record<JobStage, string> = {
  checked_in: "Checked in",
  inspection: "Inspection",
  awaiting_approval: "Waiting approval",
  in_repair: "In repair",
  washing: "Washing",
  ready: "Ready",
  delivered: "Delivered",
};

/** Stages shown to the customer on the public status page. */
export const CUSTOMER_STAGES: JobStage[] = ["checked_in", "inspection", "awaiting_approval", "in_repair", "washing", "ready", "delivered"];

const ALLOWED: Record<JobStage, JobStage[]> = {
  checked_in: ["inspection", "awaiting_approval"],
  inspection: ["awaiting_approval", "in_repair"],
  awaiting_approval: ["in_repair", "inspection"],
  in_repair: ["washing", "ready", "awaiting_approval"],
  washing: ["ready"],
  ready: ["delivered", "in_repair"],
  delivered: [],
};

export class InvalidTransitionError extends Error {
  constructor(from: JobStage, to: JobStage) {
    super(`Cannot move a job from "${STAGE_LABELS[from]}" to "${STAGE_LABELS[to]}"`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransition(from: JobStage, to: JobStage): boolean {
  return ALLOWED[from].includes(to);
}

export function nextStages(from: JobStage): JobStage[] {
  return ALLOWED[from];
}

export function assertTransition(from: JobStage, to: JobStage): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

export function isOpenStage(stage: JobStage): boolean {
  return stage !== "delivered";
}

/** Default inspection checklist; each item is ok / attention / urgent / not checked. */
export const CHECKLIST_ITEMS = [
  "Engine oil",
  "Coolant",
  "Brake pads (front)",
  "Brake pads (rear)",
  "Tyres and pressure",
  "Battery",
  "Lights and indicators",
  "Wipers",
  "Body: dents and scratches",
  "AC cooling",
] as const;

export const CHECK_RESULTS = ["ok", "attention", "urgent", "na"] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];
export type Checklist = Record<string, CheckResult>;

export function emptyChecklist(): Checklist {
  return Object.fromEntries(CHECKLIST_ITEMS.map((i) => [i, "na" as CheckResult]));
}

/** Validate a checklist from input: only known items, only known results. */
export function parseChecklist(input: unknown): Checklist {
  const base = emptyChecklist();
  if (typeof input !== "object" || input === null) return base;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (k in base && typeof v === "string" && (CHECK_RESULTS as readonly string[]).includes(v)) base[k] = v as CheckResult;
  }
  return base;
}

/** Human job card number: GP-2611-0042 (yy mm, then per-org sequence). */
export function jobNumber(seq: number, at: number): string {
  const d = new Date(at + 330 * 60_000);
  const yy = String(d.getUTCFullYear() % 100).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `GP-${yy}${mm}-${String(seq).padStart(4, "0")}`;
}
