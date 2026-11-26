import type { Metadata } from "next";
import { StatusPage } from "@/components/StatusPage";

export const metadata: Metadata = { title: "Vehicle status", robots: { index: false, follow: false } };

export default async function PublicJobPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <StatusPage token={token} />;
}
