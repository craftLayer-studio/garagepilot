import { and, eq } from "drizzle-orm";
import type { InvoiceViewProps } from "@/components/InvoiceView";
import type { DB } from "./db/client";
import { customers, jobCards, vehicles } from "./db/schema";
import { qrDataUri } from "./qr";
import { getInvoiceForJob } from "./store";

/** Everything the printable invoice needs, for staff (by org + job) and the public page (by token). */
export async function invoiceProps(db: DB, orgId: string, jobId: string): Promise<InvoiceViewProps | null> {
  const [job] = await db.select().from(jobCards).where(and(eq(jobCards.orgId, orgId), eq(jobCards.id, jobId)));
  if (!job) return null;
  const data = await getInvoiceForJob(db, orgId, jobId);
  if (!data) return null;
  const [c] = await db.select().from(customers).where(eq(customers.id, job.customerId));
  const [v] = await db.select().from(vehicles).where(eq(vehicles.id, job.vehicleId));
  return {
    org: data.org,
    invoice: data.invoice,
    customer: { name: c.name, phone: c.phone },
    vehicle: { regNo: v.regNo, make: v.make, model: v.model },
    jobNumber: job.number,
    odometerKm: job.odometerKm,
    upiLink: data.upiLink,
    upiQr: data.upiLink ? await qrDataUri(data.upiLink) : null,
  };
}
