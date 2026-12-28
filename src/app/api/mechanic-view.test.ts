import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createMemoryDb, setDbForTests, type DB } from "@/server/db/client";
import { jobCards } from "@/server/db/schema";
import { SESSION_COOKIE } from "@/server/http";
import { addLine, createInvoice, type getJob, recordPayment, sendEstimate, signSession, type StaffCtx } from "@/server/store";
import { decideAsShown, makeGarage, makeJob, VALID_GSTIN, type TestGarage } from "@/server/test-garage";
import { GET as getBoard } from "./board/route";
import { GET as getJobRoute } from "./jobs/[id]/route";
import { GET as getParts } from "./parts/route";

type JobJson = Awaited<ReturnType<typeof getJob>>;

let session: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === SESSION_COOKIE && session ? { name, value: session } : undefined) }),
}));

let db: DB;
let g: TestGarage;
let job: Awaited<ReturnType<typeof makeJob>>;

const as = (ctx: StaffCtx) => {
  session = signSession(ctx);
};
const readJob = async () => (await (await getJobRoute(new Request("http://localhost/"), { params: Promise.resolve({ id: job.id }) })).json()) as JobJson;

beforeAll(async () => {
  db = await createMemoryDb();
  setDbForTests(db);
  g = await makeGarage(db, { gstin: VALID_GSTIN });
  job = await makeJob(db, g);
  const l = await addLine(db, g.advisor, job.id, { kind: "part", partId: g.partId, qty: 100 });
  await sendEstimate(db, g.advisor, job.id);
  await decideAsShown(db, job.token, l.id, "approved");
  const inv = await createInvoice(db, g.advisor, job.id);
  await recordPayment(db, g.advisor, inv.id, { mode: "cash", amount: 50_000, reference: "SECRET-REF" });
  await db.update(jobCards).set({ mechanicId: g.mechanic.staffId }).where(eq(jobCards.id, job.id));
});

describe("what a mechanic gets from the server", () => {
  it("leaves out phone, consent, costs, money, messages and the customer link", async () => {
    as(g.mechanic);
    const data = await readJob();
    const text = JSON.stringify(data);
    expect(data.job.id).toBe(job.id);
    expect(data.customer).toEqual({ name: "Asha Test" });
    expect(data.lines[0].description).toBe("Brake pads");
    expect(text).not.toContain(job.phone.slice(3));
    expect(text).not.toContain(job.token);
    expect(text).not.toMatch(/unitCost|partsCost|70000|SECRET-REF|consent/i);
    expect([data.invoice, data.payments, data.messages, data.statusUrl]).toEqual([null, [], [], null]);
  });

  it("still gives the advisor everything", async () => {
    as(g.advisor);
    const data = await readJob();
    expect(data.customer.phone).toBe(job.phone);
    expect(data.lines[0].unitCost).toBe(70_000);
    expect(data.payments).toHaveLength(1);
    expect(data.messages.length).toBeGreaterThan(0);
    expect(data.statusUrl).toContain(job.token);
  });

  it("shows stock without cost or margin", async () => {
    as(g.mechanic);
    const text = JSON.stringify(await (await getParts()).json());
    expect(text).toContain("Brake pads");
    expect(text).not.toMatch(/unitCost|marginPct/);
    as(g.advisor);
    expect(JSON.stringify(await (await getParts()).json())).toMatch(/unitCost.*marginPct/);
  });

  it("does not put customer links on the board", async () => {
    as(g.mechanic);
    const text = JSON.stringify(await (await getBoard()).json());
    expect(text).toContain(job.id);
    expect(text).not.toContain(job.token);
  });
});
