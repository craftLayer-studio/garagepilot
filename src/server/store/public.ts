import { and, asc, eq } from "drizzle-orm";
import { isTaxInvoice, lineGross, maskPhone, paymentState, summarizeEstimate, type TaxedLine } from "@/domain";
import type { DB, Tx } from "../db/client";
import { customers, invoices, jobCards, jobPhotos, orgs, vehicles } from "../db/schema";
import { getInvoiceForJob, upiLinkFor } from "./billing";
import { applyConsent, type ConsentInput } from "./customers";
import { notFound } from "./errors";
import { sharedLines } from "./estimate";

/** What the customer sees on the QR status page. No staff names, no costs, no other customers, no lines that were not shared. */
export async function getPublicJob(db: DB, token: string) {
  // Read in a transaction: Hyperdrive may answer other reads from its cache, and the customer decides on these amounts.
  return db.transaction((tx) => readPublicJob(tx, token));
}

async function readPublicJob(db: Tx, token: string) {
  const [job] = await db.select().from(jobCards).where(eq(jobCards.token, token));
  if (!job) throw notFound("Job card");
  const [org] = await db.select().from(orgs).where(eq(orgs.id, job.orgId));
  const [v] = await db.select().from(vehicles).where(eq(vehicles.id, job.vehicleId));
  const [c] = await db.select().from(customers).where(eq(customers.id, job.customerId));
  const lines = await sharedLines(db, job);
  const photos = await db
    .select()
    .from(jobPhotos)
    .where(and(eq(jobPhotos.orgId, job.orgId), eq(jobPhotos.jobId, job.id)))
    .orderBy(asc(jobPhotos.createdAt));
  const [inv] = await db.select().from(invoices).where(and(eq(invoices.orgId, job.orgId), eq(invoices.jobId, job.id)));
  return {
    now: Date.now(),
    garage: { name: org.name, phone: org.phone, city: org.city, isDemo: org.isDemo, slug: org.slug },
    job: {
      number: job.number,
      stage: job.stage,
      stageChangedAt: job.stageChangedAt.getTime(),
      createdAt: job.createdAt.getTime(),
      promisedAt: job.promisedAt?.getTime() ?? null,
      odometerKm: job.odometerKm,
      complaints: job.complaints,
      checklist: job.checklist,
      estimateSent: job.estimateSentAt !== null,
    },
    vehicle: { regNo: v.regNo, make: v.make, model: v.model },
    customer: { name: c.name, phone: maskPhone(c.phone), consentService: c.consentService, consentMarketing: c.consentMarketing },
    lines: lines.map((l) => ({
      id: l.id,
      kind: l.kind,
      description: l.description,
      qty: l.qty,
      unitPrice: l.unitPrice,
      gstRate: l.gstRate,
      total: lineGross(l),
      status: l.status,
    })),
    summary: job.estimateSentAt ? summarizeEstimate(lines) : null,
    photos: photos.map((p) => ({ id: p.id, caption: p.caption, url: `/api/media/${p.id}?t=${token}` })),
    invoice: inv
      ? {
          number: inv.number,
          grandTotal: inv.grandTotal,
          paid: inv.paid,
          state: paymentState(inv),
          isTaxInvoice: isTaxInvoice(org.gstin, inv.lines as TaxedLine[]),
          upiLink: upiLinkFor(org, inv),
        }
      : null,
    locked: Boolean(inv) || job.stage === "delivered",
  };
}

/** Customer changes consent from the status page (opt in or out). */
export async function setConsentByToken(db: DB, token: string, consent: ConsentInput) {
  const [job] = await db.select().from(jobCards).where(eq(jobCards.token, token));
  if (!job) throw notFound("Job card");
  await applyConsent(db, job.orgId, job.customerId, consent, "status_page");
  return { ok: true };
}

export async function getGarageBySlug(db: DB, slug: string) {
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, slug));
  if (!org) throw notFound("Garage");
  return { name: org.name, city: org.city, address: org.address, phone: org.phone, isDemo: org.isDemo, slug: org.slug };
}

/** Public invoice (printable) by job token. */
export async function getPublicInvoice(db: DB, token: string) {
  const [job] = await db.select().from(jobCards).where(eq(jobCards.token, token));
  if (!job) throw notFound("Job card");
  const data = await getInvoiceForJob(db, job.orgId, job.id);
  if (!data) throw notFound("Invoice");
  return { ...data, job };
}
