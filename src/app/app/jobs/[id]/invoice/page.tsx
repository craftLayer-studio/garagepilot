import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/InvoiceView";
import { invoiceProps } from "@/server/invoice-page";
import { pageStaff } from "@/server/session-page";

export const metadata: Metadata = { title: "Invoice" };

export default async function StaffInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { db, ctx } = await pageStaff(["owner", "advisor"]);
  const props = await invoiceProps(db, ctx.orgId, (await params).id);
  if (!props) notFound();
  return <InvoiceView {...props} />;
}
