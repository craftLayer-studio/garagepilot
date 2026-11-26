import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const orgId = () => text("org_id").notNull();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** A garage (tenant). */
export const orgs = pgTable("orgs", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("car"), // car | bike | wash
  gstin: text("gstin"),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  stateCode: text("state_code").notNull().default("27"),
  phone: text("phone").notNull().default(""),
  upiVpa: text("upi_vpa"),
  isDemo: boolean("is_demo").notNull().default(false),
  jobSeq: integer("job_seq").notNull().default(0),
  invoiceSeq: integer("invoice_seq").notNull().default(0),
  serviceIntervalKm: integer("service_interval_km").notNull().default(10000),
  serviceIntervalMonths: integer("service_interval_months").notNull().default(12),
  createdAt: createdAt(),
});

export const staff = pgTable(
  "staff",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    role: text("role").notNull(), // owner | advisor | mechanic
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("staff_phone_uq").on(t.phone)],
);

export const otpCodes = pgTable("otp_codes", {
  id: id(),
  phone: text("phone").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const bays = pgTable("bays", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  position: integer("position").notNull().default(0),
});

export const customers = pgTable(
  "customers",
  {
    id: id(),
    orgId: orgId(),
    phone: text("phone").notNull(),
    name: text("name").notNull(),
    kind: text("kind").notNull().default("retail"),
    consentService: boolean("consent_service").notNull().default(false),
    consentMarketing: boolean("consent_marketing").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("customers_org_phone_uq").on(t.orgId, t.phone)],
);

export const consentRecords = pgTable(
  "consent_records",
  {
    id: id(),
    orgId: orgId(),
    customerId: text("customer_id").notNull(),
    purpose: text("purpose").notNull(),
    granted: boolean("granted").notNull(),
    noticeVersion: text("notice_version").notNull(),
    channel: text("channel").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("consent_customer_idx").on(t.orgId, t.customerId)],
);

export const vehicles = pgTable(
  "vehicles",
  {
    id: id(),
    orgId: orgId(),
    customerId: text("customer_id").notNull(),
    regNo: text("reg_no").notNull(),
    kind: text("kind").notNull().default("car"),
    make: text("make").notNull().default(""),
    model: text("model").notNull().default(""),
    fuel: text("fuel").notNull().default("petrol"),
    year: integer("year"),
    avgDailyKm: integer("avg_daily_km"),
    lastOdometerKm: integer("last_odometer_km"),
    lastOdometerAt: timestamp("last_odometer_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("vehicles_org_reg_uq").on(t.orgId, t.regNo)],
);

export const odometerReadings = pgTable("odometer_readings", {
  id: id(),
  orgId: orgId(),
  vehicleId: text("vehicle_id").notNull(),
  km: integer("km").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }).notNull(),
});

export const jobCards = pgTable(
  "job_cards",
  {
    id: id(),
    orgId: orgId(),
    number: text("number").notNull(),
    /** Unguessable token for the public status page and QR. */
    token: text("token").notNull().unique(),
    customerId: text("customer_id").notNull(),
    vehicleId: text("vehicle_id").notNull(),
    stage: text("stage").notNull().default("checked_in"),
    odometerKm: integer("odometer_km").notNull(),
    fuelLevel: text("fuel_level").notNull().default("half"),
    complaints: jsonb("complaints").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    checklist: jsonb("checklist").$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
    notes: text("notes").notNull().default(""),
    bayId: text("bay_id"),
    mechanicId: text("mechanic_id"),
    advisorId: text("advisor_id"),
    promisedAt: timestamp("promised_at", { withTimezone: true }),
    estimateSentAt: timestamp("estimate_sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("jobs_org_stage_idx").on(t.orgId, t.stage)],
);

export const jobPhotos = pgTable("job_photos", {
  id: id(),
  orgId: orgId(),
  jobId: text("job_id").notNull(),
  /** Path relative to the uploads root. */
  path: text("path").notNull(),
  mime: text("mime").notNull(),
  caption: text("caption").notNull().default(""),
  createdAt: createdAt(),
});

export const parts = pgTable("parts", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  brand: text("brand").notNull().default(""),
  sku: text("sku").notNull().default(""),
  hsn: text("hsn").notNull(),
  gstRate: integer("gst_rate").notNull().default(18),
  unit: text("unit").notNull().default("pc"),
  unitCost: integer("unit_cost").notNull(),
  sellPrice: integer("sell_price").notNull(),
  /** Hundredths of a unit. */
  stock: integer("stock").notNull().default(0),
  reorderLevel: integer("reorder_level").notNull().default(0),
  createdAt: createdAt(),
});

export const stockMovements = pgTable("stock_movements", {
  id: id(),
  orgId: orgId(),
  partId: text("part_id").notNull(),
  kind: text("kind").notNull(), // purchase | job_use | adjust
  qty: integer("qty").notNull(), // signed hundredths
  unitCost: integer("unit_cost").notNull(),
  supplier: text("supplier"),
  reference: text("reference"),
  jobId: text("job_id"),
  createdAt: createdAt(),
});

export const estimateLines = pgTable(
  "estimate_lines",
  {
    id: id(),
    orgId: orgId(),
    jobId: text("job_id").notNull(),
    kind: text("kind").notNull(), // part | labour
    partId: text("part_id"),
    description: text("description").notNull(),
    code: text("code").notNull(),
    qty: integer("qty").notNull(),
    unitPrice: integer("unit_price").notNull(),
    unitCost: integer("unit_cost").notNull().default(0),
    gstRate: integer("gst_rate").notNull(),
    status: text("status").notNull().default("proposed"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("lines_job_idx").on(t.orgId, t.jobId)],
);

export const tasks = pgTable("mechanic_tasks", {
  id: id(),
  orgId: orgId(),
  jobId: text("job_id").notNull(),
  mechanicId: text("mechanic_id").notNull(),
  title: text("title").notNull(),
  status: text("status").notNull().default("todo"), // todo | doing | done
  startedAt: timestamp("started_at", { withTimezone: true }),
  doneAt: timestamp("done_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    orgId: orgId(),
    jobId: text("job_id").notNull(),
    number: text("number").notNull(),
    /** Frozen line snapshot (TaxedLine[]). */
    lines: jsonb("lines").$type<unknown[]>().notNull(),
    partsTaxable: integer("parts_taxable").notNull(),
    labourTaxable: integer("labour_taxable").notNull(),
    taxable: integer("taxable").notNull(),
    cgst: integer("cgst").notNull(),
    sgst: integer("sgst").notNull(),
    igst: integer("igst").notNull(),
    roundOff: integer("round_off").notNull(),
    grandTotal: integer("grand_total").notNull(),
    partsCost: integer("parts_cost").notNull().default(0),
    paid: integer("paid").notNull().default(0),
    status: text("status").notNull().default("unpaid"), // unpaid | partial | paid
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("invoices_job_uq").on(t.jobId), uniqueIndex("invoices_org_number_uq").on(t.orgId, t.number)],
);

export const payments = pgTable("payments", {
  id: id(),
  orgId: orgId(),
  invoiceId: text("invoice_id").notNull(),
  mode: text("mode").notNull(), // cash | upi | card
  amount: integer("amount").notNull(),
  reference: text("reference"),
  createdAt: createdAt(),
});

export const serviceDues = pgTable("service_dues", {
  id: id(),
  orgId: orgId(),
  vehicleId: text("vehicle_id").notNull(),
  customerId: text("customer_id").notNull(),
  sourceJobId: text("source_job_id"),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  dueKm: integer("due_km").notNull(),
  basis: text("basis").notNull(),
  remindersSent: jsonb("reminders_sent").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  status: text("status").notNull().default("open"), // open | booked | done
  createdAt: createdAt(),
});

export const bookings = pgTable("bookings", {
  id: id(),
  orgId: orgId(),
  customerId: text("customer_id").notNull(),
  regNo: text("reg_no").notNull(),
  preferredDate: text("preferred_date").notNull(),
  note: text("note").notNull().default(""),
  source: text("source").notNull().default("qr"), // qr | reminder | offer
  serviceDueId: text("service_due_id"),
  status: text("status").notNull().default("new"), // new | confirmed | cancelled | arrived
  createdAt: createdAt(),
});

export const campaigns = pgTable("campaigns", {
  id: id(),
  orgId: orgId(),
  kind: text("kind").notNull(), // offer | review
  title: text("title").notNull(),
  body: text("body").notNull(),
  token: text("token").notNull().unique(),
  sent: integer("sent").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  createdAt: createdAt(),
});

/** Simulated messaging adapter output: every WhatsApp/SMS the app would send. */
export const outbox = pgTable(
  "outbox",
  {
    id: id(),
    orgId: orgId(),
    channel: text("channel").notNull(), // whatsapp | sms | email
    category: text("category").notNull(), // service | marketing
    template: text("template").notNull(),
    toPhone: text("to_phone").notNull(),
    customerId: text("customer_id"),
    body: text("body").notNull(),
    link: text("link"),
    status: text("status").notNull().default("simulated"),
    refId: text("ref_id"),
    createdAt: createdAt(),
  },
  (t) => [index("outbox_org_idx").on(t.orgId, t.createdAt)],
);
