"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { STAGE_LABELS, type JobStage } from "@/domain";

type BadgeVariant = "neutral" | "info" | "success" | "warning" | "error" | "blue" | "cyan" | "green" | "orange" | "purple" | "teal";

const STAGE_VARIANT: Record<JobStage, BadgeVariant> = {
  checked_in: "neutral",
  inspection: "blue",
  awaiting_approval: "warning",
  in_repair: "orange",
  washing: "cyan",
  ready: "success",
  delivered: "neutral",
};

export function StageBadge({ stage }: { stage: string }) {
  const s = stage as JobStage;
  return <Badge variant={STAGE_VARIANT[s] ?? "neutral"} label={STAGE_LABELS[s] ?? stage} />;
}

export function DemoBadge() {
  return <Badge variant="purple" label="Demo" />;
}

export function ErrorBanner({ error }: { error?: string | null }) {
  if (!error) return null;
  return <Banner status="error" title={error} />;
}

export function LineStatusBadge({ status }: { status: string }) {
  if (status === "approved") return <Badge variant="success" label="Approved" />;
  if (status === "declined") return <Badge variant="error" label="Declined" />;
  if (status === "draft") return <Badge variant="neutral" label="Not shared yet" />;
  return <Badge variant="warning" label="Waiting" />;
}
