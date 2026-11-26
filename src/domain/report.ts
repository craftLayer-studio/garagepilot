import type { JobStage } from "./jobcard";
import { JOB_STAGES } from "./jobcard";
import type { Paise } from "./money";

export interface ReportInput {
  jobs: { stage: JobStage }[];
  invoices: { issuedAt: number; grandTotal: Paise; partsTaxable: Paise; labourTaxable: Paise }[];
  partSales: { at: number; revenue: Paise; cost: Paise }[];
  payments: { at: number; amount: Paise; mode: string }[];
}

export interface Report {
  jobsByStage: Record<JobStage, number>;
  openJobs: number;
  invoiceCount: number;
  revenue: Paise;
  partsRevenue: Paise;
  labourRevenue: Paise;
  partsCost: Paise;
  partsMargin: Paise;
  partsMarginPct: number;
  averageOrderValue: Paise;
  collected: Paise;
  outstanding: Paise;
}

/** Owner dashboard numbers for invoices/payments issued at or after `since`. */
export function buildReport(input: ReportInput, since: number): Report {
  const jobsByStage = Object.fromEntries(JOB_STAGES.map((s) => [s, 0])) as Record<JobStage, number>;
  for (const j of input.jobs) jobsByStage[j.stage] += 1;
  const inv = input.invoices.filter((i) => i.issuedAt >= since);
  const sales = input.partSales.filter((s) => s.at >= since);
  const revenue = inv.reduce((a, i) => a + i.grandTotal, 0);
  const partsRevenue = sales.reduce((a, s) => a + s.revenue, 0);
  const partsCost = sales.reduce((a, s) => a + s.cost, 0);
  const collected = input.payments.filter((p) => p.at >= since).reduce((a, p) => a + p.amount, 0);
  return {
    jobsByStage,
    openJobs: input.jobs.filter((j) => j.stage !== "delivered").length,
    invoiceCount: inv.length,
    revenue,
    partsRevenue: inv.reduce((a, i) => a + i.partsTaxable, 0),
    labourRevenue: inv.reduce((a, i) => a + i.labourTaxable, 0),
    partsCost,
    partsMargin: partsRevenue - partsCost,
    partsMarginPct: partsRevenue > 0 ? Math.round(((partsRevenue - partsCost) / partsRevenue) * 1000) / 10 : 0,
    averageOrderValue: inv.length ? Math.round(revenue / inv.length) : 0,
    collected,
    outstanding: Math.max(0, revenue - collected),
  };
}
