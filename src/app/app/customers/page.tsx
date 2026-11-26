import type { Metadata } from "next";
import { Customers } from "@/components/Customers";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage() {
  await pageStaff(["owner", "advisor"]);
  return <Customers />;
}
