import type { Metadata } from "next";
import { CheckInForm } from "@/components/CheckInForm";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Check-in" };

export default async function CheckInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageStaff(["owner", "advisor"]);
  const reg = (await searchParams).reg;
  return <CheckInForm initialRegNo={typeof reg === "string" ? reg.slice(0, 20) : ""} />;
}
