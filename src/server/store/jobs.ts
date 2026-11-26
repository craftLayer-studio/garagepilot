import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import {
  assertTransition,
  averageDailyKm,
  DEFAULT_DAILY_KM,
  emptyChecklist,
  formatRegNo,
  InvalidTransitionError,
  jobNumber,
  nextServiceDue,
  STAGE_LABELS,
  type Checklist,
  type FuelLevel,
  type JobStage,
  type VehicleKind,
} from "@/domain";
import type { DB } from "../db/client";
import {
  bays,
  customers,
  estimateLines,
  invoices,
  jobCards,
  jobPhotos,
  odometerReadings,
  orgs,
  outbox,
  payments,
  serviceDues,
  staff,
  tasks,
  vehicles,
} from "../db/schema";
import { appUrl } from "../env";
import { DESK, type Role, type StaffCtx } from "./context";
import { applyConsent, upsertCustomer, type ConsentInput } from "./customers";
import { forbidden, notFound, StoreError } from "./errors";
import { newId, newToken } from "./ids";
import { sendToCustomer } from "./messaging";

export function requireRole(ctx: StaffCtx, roles: Role[]): void {
  if (!roles.includes(ctx.role)) throw forbidden();
}

export const statusLink = (token: string) => `${appUrl()}/j/${token}`;

export interface CheckInInput {
  phone: string;
  name: string;
  consent: ConsentInput;
  regNo: string;
  kind: VehicleKind;
  make: string;
  model: string;
  fuel: string;
  odometerKm: number;
  fuelLevel: FuelLevel;
  complaints: string[];
  checklist: Checklist;
  promisedAt?: number;
  now?: number;
}

/** Check a vehicle in: customer + vehicle upsert, odometer reading, new job card, status link message. */
export async function checkIn(db: DB, ctx: StaffCtx, input: CheckInInput) {
  requireRole(ctx, DESK);
  const now = input.now ?? Date.now();
  return db.transaction(async (tx) => {
    const customer = await upsertCustomer(tx, ctx.orgId, { phone: input.phone, name: input.name });
    await applyConsent(tx, ctx.orgId, customer.id, input.consent, "staff_app");

    let [vehicle] = await tx
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.orgId, ctx.orgId), eq(vehicles.regNo, input.regNo)));
    if (vehicle && vehicle.lastOdometerKm !== null && input.odometerKm < vehicle.lastOdometerKm) {
      throw new StoreError(400, `Odometer ${input.odometerKm} km is below the last reading of ${vehicle.lastOdometerKm} km`);
    }
    const [open] = vehicle
      ? await tx
          .select({ id: jobCards.id })
          .from(jobCards)
          .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.vehicleId, vehicle.id), ne(jobCards.stage, "delivered")))
      : [];
    if (open) throw new StoreError(409, `${formatRegNo(input.regNo)} already has an open job card`);

    if (!vehicle) {
      const v = {
        id: newId(),
        orgId: ctx.orgId,
        customerId: customer.id,
        regNo: input.regNo,
        kind: input.kind,
        make: input.make,
        model: input.model,
        fuel: input.fuel,
      };
      await tx.insert(vehicles).values(v);
      [vehicle] = await tx.select().from(vehicles).where(eq(vehicles.id, v.id));
    }

    await tx.insert(odometerReadings).values({
      id: newId(),
      orgId: ctx.orgId,
      vehicleId: vehicle.id,
      km: input.odometerKm,
      readAt: new Date(now),
    });
    const readings = await tx
      .select()
      .from(odometerReadings)
      .where(and(eq(odometerReadings.orgId, ctx.orgId), eq(odometerReadings.vehicleId, vehicle.id)));
    const avg = averageDailyKm(
      readings.map((r) => ({ at: r.readAt.getTime(), km: r.km })),
      DEFAULT_DAILY_KM[(vehicle.kind as VehicleKind) ?? "car"] ?? 30,
    );
    await tx
      .update(vehicles)
      .set({
        customerId: customer.id,
        make: input.make || vehicle.make,
        model: input.model || vehicle.model,
        avgDailyKm: avg,
        lastOdometerKm: input.odometerKm,
        lastOdometerAt: new Date(now),
      })
      .where(eq(vehicles.id, vehicle.id));

    const [org] = await tx.select().from(orgs).where(eq(orgs.id, ctx.orgId));
    const seq = org.jobSeq + 1;
    await tx.update(orgs).set({ jobSeq: seq }).where(eq(orgs.id, ctx.orgId));

    const job = {
      id: newId(),
      orgId: ctx.orgId,
      number: jobNumber(seq, now),
      token: newToken(),
      customerId: customer.id,
      vehicleId: vehicle.id,
      stage: "checked_in",
      odometerKm: input.odometerKm,
      fuelLevel: input.fuelLevel,
      complaints: input.complaints,
      checklist: { ...emptyChecklist(), ...input.checklist },
      advisorId: ctx.staffId,
      promisedAt: input.promisedAt ? new Date(input.promisedAt) : null,
      createdAt: new Date(now),
      stageChangedAt: new Date(now),
    };
    await tx.insert(jobCards).values(job);
    const vehicleName = [input.make || vehicle.make, input.model || vehicle.model].filter(Boolean).join(" ");
    await sendToCustomer(tx, {
      orgId: ctx.orgId,
      customerId: customer.id,
      category: "service",
      template: "checkin",
      body: `${org.name}: your ${vehicleName} ${formatRegNo(input.regNo)} is checked in (job ${job.number}). Track live status here:`,
      link: statusLink(job.token),
      refId: job.id,
    });
    return { id: job.id, number: job.number, token: job.token };
  });
}

/** Board data for the operations screen: open jobs with names, plus bays and mechanics. */
export async function listBoard(db: DB, ctx: StaffCtx) {
  const jobs = await db
    .select({
      id: jobCards.id,
      number: jobCards.number,
      token: jobCards.token,
      stage: jobCards.stage,
      bayId: jobCards.bayId,
      mechanicId: jobCards.mechanicId,
      promisedAt: jobCards.promisedAt,
      createdAt: jobCards.createdAt,
      stageChangedAt: jobCards.stageChangedAt,
      complaints: jobCards.complaints,
      regNo: vehicles.regNo,
      make: vehicles.make,
      model: vehicles.model,
      customerName: customers.name,
    })
    .from(jobCards)
    .innerJoin(vehicles, eq(vehicles.id, jobCards.vehicleId))
    .innerJoin(customers, eq(customers.id, jobCards.customerId))
    .where(and(eq(jobCards.orgId, ctx.orgId), ne(jobCards.stage, "delivered")))
    .orderBy(asc(jobCards.createdAt));
  const bayRows = await db.select().from(bays).where(eq(bays.orgId, ctx.orgId)).orderBy(asc(bays.position));
  const mechanics = await db
    .select({ id: staff.id, name: staff.name, role: staff.role })
    .from(staff)
    .where(and(eq(staff.orgId, ctx.orgId), eq(staff.active, true)));
  const jobIds = jobs.map((j) => j.id);
  const taskRows = jobIds.length
    ? await db.select().from(tasks).where(and(eq(tasks.orgId, ctx.orgId), inArray(tasks.jobId, jobIds)))
    : [];
  const visible = ctx.role === "mechanic" ? jobs.filter((j) => j.mechanicId === ctx.staffId) : jobs;
  return {
    now: Date.now(),
    role: ctx.role,
    staffId: ctx.staffId,
    jobs: visible.map((j) => ({
      ...j,
      promisedAt: j.promisedAt?.getTime() ?? null,
      createdAt: j.createdAt.getTime(),
      stageChangedAt: j.stageChangedAt.getTime(),
      tasksOpen: taskRows.filter((t) => t.jobId === j.id && t.status !== "done").length,
      tasksTotal: taskRows.filter((t) => t.jobId === j.id).length,
    })),
    bays: bayRows,
    mechanics: mechanics.filter((m) => m.role === "mechanic"),
    myTasks: taskRows
      .filter((t) => t.mechanicId === ctx.staffId && t.status !== "done")
      .map((t) => ({ ...t, job: jobs.find((j) => j.id === t.jobId)?.number ?? "" })),
  };
}

async function loadJob(db: DB, ctx: StaffCtx, jobId: string) {
  const [job] = await db.select().from(jobCards).where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.id, jobId)));
  if (!job) throw notFound("Job card");
  if (ctx.role === "mechanic" && job.mechanicId !== ctx.staffId) throw forbidden();
  return job;
}

/** Full job card for staff. */
export async function getJob(db: DB, ctx: StaffCtx, jobId: string) {
  const job = await loadJob(db, ctx, jobId);
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, job.vehicleId));
  const [customer] = await db.select().from(customers).where(eq(customers.id, job.customerId));
  const lines = await db
    .select()
    .from(estimateLines)
    .where(and(eq(estimateLines.orgId, ctx.orgId), eq(estimateLines.jobId, job.id)))
    .orderBy(asc(estimateLines.createdAt));
  const photos = await db
    .select()
    .from(jobPhotos)
    .where(and(eq(jobPhotos.orgId, ctx.orgId), eq(jobPhotos.jobId, job.id)))
    .orderBy(asc(jobPhotos.createdAt));
  const taskRows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.orgId, ctx.orgId), eq(tasks.jobId, job.id)))
    .orderBy(asc(tasks.createdAt));
  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.orgId, ctx.orgId), eq(invoices.jobId, job.id)));
  const pays = invoice
    ? await db.select().from(payments).where(and(eq(payments.orgId, ctx.orgId), eq(payments.invoiceId, invoice.id)))
    : [];
  const messages = await db
    .select()
    .from(outbox)
    .where(and(eq(outbox.orgId, ctx.orgId), eq(outbox.refId, job.id)))
    .orderBy(desc(outbox.createdAt));
  const team = await db
    .select({ id: staff.id, name: staff.name, role: staff.role })
    .from(staff)
    .where(eq(staff.orgId, ctx.orgId));
  const bayRows = await db.select().from(bays).where(eq(bays.orgId, ctx.orgId)).orderBy(asc(bays.position));
  return {
    now: Date.now(),
    role: ctx.role,
    job: {
      ...job,
      createdAt: job.createdAt.getTime(),
      stageChangedAt: job.stageChangedAt.getTime(),
      promisedAt: job.promisedAt?.getTime() ?? null,
      estimateSentAt: job.estimateSentAt?.getTime() ?? null,
      deliveredAt: job.deliveredAt?.getTime() ?? null,
    },
    statusUrl: statusLink(job.token),
    vehicle,
    customer,
    lines,
    photos: photos.map((p) => ({ id: p.id, caption: p.caption, url: `/api/media/${p.id}` })),
    tasks: taskRows,
    invoice: invoice ?? null,
    payments: pays,
    messages,
    team,
    bays: bayRows,
  };
}

/** Update checklist, notes and complaints. */
export async function updateJob(
  db: DB,
  ctx: StaffCtx,
  jobId: string,
  patch: { checklist?: Checklist; notes?: string; complaints?: string[] },
) {
  const job = await loadJob(db, ctx, jobId);
  if (job.stage === "delivered") throw new StoreError(409, "Delivered job cards are closed");
  await db
    .update(jobCards)
    .set({
      ...(patch.checklist ? { checklist: patch.checklist } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
      ...(patch.complaints ? { complaints: patch.complaints } : {}),
    })
    .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.id, jobId)));
  return { ok: true };
}

/** Assign a bay and/or mechanic. */
export async function assignJob(db: DB, ctx: StaffCtx, jobId: string, input: { bayId?: string | null; mechanicId?: string | null }) {
  requireRole(ctx, DESK);
  await loadJob(db, ctx, jobId);
  if (input.bayId) {
    const [b] = await db.select().from(bays).where(and(eq(bays.orgId, ctx.orgId), eq(bays.id, input.bayId)));
    if (!b) throw notFound("Bay");
    const [busy] = await db
      .select({ id: jobCards.id, number: jobCards.number })
      .from(jobCards)
      .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.bayId, input.bayId), ne(jobCards.stage, "delivered"), ne(jobCards.id, jobId)));
    if (busy) throw new StoreError(409, `${b.name} is in use by ${busy.number}`);
  }
  if (input.mechanicId) {
    const [m] = await db.select().from(staff).where(and(eq(staff.orgId, ctx.orgId), eq(staff.id, input.mechanicId)));
    if (!m || m.role !== "mechanic") throw notFound("Mechanic");
  }
  await db
    .update(jobCards)
    .set({
      ...(input.bayId !== undefined ? { bayId: input.bayId } : {}),
      ...(input.mechanicId !== undefined ? { mechanicId: input.mechanicId } : {}),
    })
    .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.id, jobId)));
  return { ok: true };
}

const MECHANIC_MOVES: JobStage[] = ["in_repair", "washing", "ready"];

/**
 * Move a job to another stage. Mechanics may only move their own jobs between repair, washing and ready.
 * Ready sends a "vehicle ready" message; delivery needs a fully paid invoice and books the next service due.
 */
export async function moveStage(db: DB, ctx: StaffCtx, jobId: string, to: JobStage, now = Date.now()) {
  const job = await loadJob(db, ctx, jobId);
  const from = job.stage as JobStage;
  try {
    assertTransition(from, to);
  } catch (e) {
    if (e instanceof InvalidTransitionError) throw new StoreError(409, e.message);
    throw e;
  }
  if (ctx.role === "mechanic" && !(MECHANIC_MOVES.includes(from) && MECHANIC_MOVES.includes(to))) throw forbidden();

  return db.transaction(async (tx) => {
    const [org] = await tx.select().from(orgs).where(eq(orgs.id, ctx.orgId));
    const [vehicle] = await tx.select().from(vehicles).where(eq(vehicles.id, job.vehicleId));
    const vname = `${[vehicle.make, vehicle.model].filter(Boolean).join(" ")} ${formatRegNo(vehicle.regNo)}`;
    if (to === "delivered") {
      const [inv] = await tx.select().from(invoices).where(and(eq(invoices.orgId, ctx.orgId), eq(invoices.jobId, jobId)));
      if (!inv) throw new StoreError(409, "Create the invoice before delivery");
      if (inv.status !== "paid") throw new StoreError(409, "Record full payment before delivery");
      const due = nextServiceDue({
        serviceAt: now,
        odometerKm: job.odometerKm,
        interval: { km: org.serviceIntervalKm, months: org.serviceIntervalMonths },
        avgDailyKm: vehicle.avgDailyKm ?? 30,
      });
      await tx
        .update(serviceDues)
        .set({ status: "done" })
        .where(and(eq(serviceDues.orgId, ctx.orgId), eq(serviceDues.vehicleId, vehicle.id), ne(serviceDues.status, "done")));
      await tx.insert(serviceDues).values({
        id: newId(),
        orgId: ctx.orgId,
        vehicleId: vehicle.id,
        customerId: job.customerId,
        sourceJobId: job.id,
        dueAt: new Date(due.dueAt),
        dueKm: due.dueKm,
        basis: due.basis,
      });
    }
    await tx
      .update(jobCards)
      .set({ stage: to, stageChangedAt: new Date(now), ...(to === "delivered" ? { deliveredAt: new Date(now), bayId: null } : {}) })
      .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.id, jobId)));
    if (to === "ready" || to === "in_repair" || to === "delivered") {
      const body =
        to === "ready"
          ? `${org.name}: your ${vname} is ready for pickup. Invoice and UPI payment link:`
          : to === "in_repair"
            ? `${org.name}: work has started on your ${vname}. Status: ${STAGE_LABELS.in_repair}.`
            : `${org.name}: thank you! ${vname} delivered. We will remind you when the next service is due.`;
      await sendToCustomer(tx, {
        orgId: ctx.orgId,
        customerId: job.customerId,
        category: "service",
        template: `stage_${to}`,
        body,
        link: statusLink(job.token),
        refId: job.id,
      });
    }
    return { ok: true, stage: to };
  });
}

/** Add a mechanic task to a job. */
export async function addTask(db: DB, ctx: StaffCtx, jobId: string, input: { title: string; mechanicId: string }) {
  requireRole(ctx, DESK);
  await loadJob(db, ctx, jobId);
  const [m] = await db.select().from(staff).where(and(eq(staff.orgId, ctx.orgId), eq(staff.id, input.mechanicId)));
  if (!m || m.role !== "mechanic") throw notFound("Mechanic");
  const id = newId();
  await db.insert(tasks).values({ id, orgId: ctx.orgId, jobId, mechanicId: m.id, title: input.title });
  return { id };
}

/** Start or finish a task. Mechanics may only update their own tasks. */
export async function updateTask(db: DB, ctx: StaffCtx, taskId: string, status: "todo" | "doing" | "done", now = Date.now()) {
  const [t] = await db.select().from(tasks).where(and(eq(tasks.orgId, ctx.orgId), eq(tasks.id, taskId)));
  if (!t) throw notFound("Task");
  if (ctx.role === "mechanic" && t.mechanicId !== ctx.staffId) throw forbidden();
  await db
    .update(tasks)
    .set({
      status,
      ...(status === "doing" && !t.startedAt ? { startedAt: new Date(now) } : {}),
      ...(status === "done" ? { doneAt: new Date(now) } : { doneAt: null }),
    })
    .where(and(eq(tasks.orgId, ctx.orgId), eq(tasks.id, taskId)));
  return { ok: true };
}

/** Record an uploaded inspection photo. The file is written by the caller (see media.ts). */
export async function addPhoto(db: DB, ctx: StaffCtx, jobId: string, p: { id: string; path: string; mime: string; caption: string }) {
  const job = await loadJob(db, ctx, jobId);
  if (job.stage === "delivered") throw new StoreError(409, "Delivered job cards are closed");
  await db.insert(jobPhotos).values({ id: p.id, orgId: ctx.orgId, jobId, path: p.path, mime: p.mime, caption: p.caption });
  return { id: p.id };
}

/** Delivered jobs, newest first, for history. */
export async function listHistory(db: DB, ctx: StaffCtx, limit = 50) {
  return db
    .select({
      id: jobCards.id,
      number: jobCards.number,
      deliveredAt: jobCards.deliveredAt,
      regNo: vehicles.regNo,
      customerName: customers.name,
    })
    .from(jobCards)
    .innerJoin(vehicles, eq(vehicles.id, jobCards.vehicleId))
    .innerJoin(customers, eq(customers.id, jobCards.customerId))
    .where(and(eq(jobCards.orgId, ctx.orgId), eq(jobCards.stage, "delivered")))
    .orderBy(desc(jobCards.deliveredAt))
    .limit(limit);
}
