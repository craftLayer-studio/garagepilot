import { and, asc, desc, eq } from "drizzle-orm";
import { isLowStock, marginPercent, type Qty100 } from "@/domain";
import type { DB } from "../db/client";
import { parts, stockMovements } from "../db/schema";
import { DESK, type StaffCtx } from "./context";
import { notFound, StoreError } from "./errors";
import { validatePartInput } from "./estimate";
import { newId } from "./ids";
import { requireRole } from "./jobs";

/** Parts with stock. Cost and margin are for the owner and advisor only. */
export async function listParts(db: DB, ctx: StaffCtx) {
  const rows = await db.select().from(parts).where(eq(parts.orgId, ctx.orgId)).orderBy(asc(parts.name));
  const desk = DESK.includes(ctx.role);
  return rows.map(({ unitCost, ...p }) => ({
    ...p,
    low: isLowStock(p.stock, p.reorderLevel),
    ...(desk ? { unitCost, marginPct: marginPercent(p.sellPrice, unitCost) } : {}),
  }));
}

export interface PartInput {
  name: string;
  brand: string;
  sku: string;
  hsn: string;
  gstRate: number;
  unit: string;
  unitCost: number;
  sellPrice: number;
  reorderLevel: Qty100;
}

export async function createPart(db: DB, ctx: StaffCtx, input: PartInput) {
  requireRole(ctx, DESK);
  validatePartInput(input);
  if (input.sellPrice < input.unitCost) throw new StoreError(400, "Selling price is below cost");
  const id = newId();
  await db.insert(parts).values({ id, orgId: ctx.orgId, ...input, stock: 0 });
  return { id };
}

/** Purchase entry: adds stock and updates the part's unit cost to the latest purchase price. */
export async function recordPurchase(
  db: DB,
  ctx: StaffCtx,
  input: { partId: string; qty: Qty100; unitCost: number; supplier: string; reference: string },
) {
  requireRole(ctx, DESK);
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(parts).where(and(eq(parts.orgId, ctx.orgId), eq(parts.id, input.partId))).for("update");
    if (!p) throw notFound("Part");
    await tx.insert(stockMovements).values({
      id: newId(),
      orgId: ctx.orgId,
      partId: p.id,
      kind: "purchase",
      qty: input.qty,
      unitCost: input.unitCost,
      supplier: input.supplier,
      reference: input.reference,
    });
    const stock = p.stock + input.qty;
    await tx.update(parts).set({ stock, unitCost: input.unitCost }).where(eq(parts.id, p.id));
    return { ok: true, stock };
  });
}

export async function listMovements(db: DB, ctx: StaffCtx, limit = 30) {
  return db
    .select({
      id: stockMovements.id,
      kind: stockMovements.kind,
      qty: stockMovements.qty,
      supplier: stockMovements.supplier,
      reference: stockMovements.reference,
      createdAt: stockMovements.createdAt,
      partName: parts.name,
      unit: parts.unit,
    })
    .from(stockMovements)
    .innerJoin(parts, eq(parts.id, stockMovements.partId))
    .where(eq(stockMovements.orgId, ctx.orgId))
    .orderBy(desc(stockMovements.createdAt))
    .limit(limit);
}
