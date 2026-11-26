import type { Paise } from "./money";
import { lineAmount, type Qty100 } from "./quantity";

export class StockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StockError";
  }
}

/** New stock after using `qty`. Stock may not go below zero. */
export function deductStock(stock: Qty100, qty: Qty100, partName: string): Qty100 {
  if (qty <= 0) throw new StockError("Quantity must be positive");
  if (qty > stock) throw new StockError(`Not enough stock of ${partName}: ${stock / 100} left, ${qty / 100} needed`);
  return stock - qty;
}

export function isLowStock(stock: Qty100, reorderLevel: Qty100): boolean {
  return stock <= reorderLevel;
}

/** Margin on selling `qty` of a part: (sell price - cost) x qty, before GST. */
export function partMargin(sellPrice: Paise, unitCost: Paise, qty: Qty100): Paise {
  return lineAmount(sellPrice, qty) - lineAmount(unitCost, qty);
}

export function marginPercent(sellPrice: Paise, unitCost: Paise): number {
  if (sellPrice <= 0) return 0;
  return Math.round(((sellPrice - unitCost) / sellPrice) * 1000) / 10;
}
