import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { InvoiceView } from "@/components/InvoiceView";
import { getDb } from "@/server/db/client";
import { jobCards } from "@/server/db/schema";
import { invoiceProps } from "@/server/invoice-page";

export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

export default async function PublicInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound();
  const db = await getDb();
  const [job] = await db.select().from(jobCards).where(eq(jobCards.token, token));
  if (!job) notFound();
  const props = await invoiceProps(db, job.orgId, job.id);
  if (!props) notFound();
  return <Layout height="auto" contentWidth={900} content={<LayoutContent padding={4} isScrollable={false}><InvoiceView {...props} /></LayoutContent>} />;
}
