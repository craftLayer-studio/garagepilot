import type { Metadata } from "next";
import { JobDetail } from "@/components/JobDetail";

export const metadata: Metadata = { title: "Job card" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JobDetail id={id} />;
}
