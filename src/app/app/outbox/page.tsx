import type { Metadata } from "next";
import { Outbox } from "@/components/Outbox";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Outbox" };

export default async function OutboxPage() {
  await pageStaff(["owner", "advisor"]);
  return <Outbox />;
}
