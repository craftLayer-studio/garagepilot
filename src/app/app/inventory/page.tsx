import type { Metadata } from "next";
import { Inventory } from "@/components/Inventory";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Parts" };

export default async function InventoryPage() {
  const { ctx } = await pageStaff();
  return <Inventory canEdit={ctx.role !== "mechanic"} />;
}
