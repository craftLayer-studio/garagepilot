import type { Metadata } from "next";
import { Reminders } from "@/components/Reminders";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Reminders" };

export default async function RemindersPage() {
  await pageStaff(["owner", "advisor"]);
  return <Reminders />;
}
