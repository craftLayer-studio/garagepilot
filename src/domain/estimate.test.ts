import { describe, expect, it } from "vitest";
import { matchesSeen, summarizeEstimate } from "./estimate";

const line = { description: "Brake pads", qty: 100, unitPrice: 100_000, gstRate: 18 };
const seen = { description: "Brake pads", qty: 100, gstRate: 18, total: 118_000 };

describe("what the customer saw", () => {
  it("matches only the same item, quantity, tax and amount", () => {
    expect(matchesSeen(line, seen)).toBe(true);
    expect(matchesSeen({ ...line, unitPrice: 100_001 }, seen)).toBe(false);
    expect(matchesSeen({ ...line, qty: 200 }, seen)).toBe(false);
    expect(matchesSeen({ ...line, gstRate: 0 }, seen)).toBe(false);
    expect(matchesSeen({ ...line, description: "Brake pads (used)" }, seen)).toBe(false);
  });

  it("counts lines that are not shared yet and treats them as undecided", () => {
    const s = summarizeEstimate([
      { ...line, status: "approved" },
      { ...line, status: "draft" },
    ]);
    expect(s.draft).toBe(1);
    expect(s.approved).toBe(1);
    expect(s.allDecided).toBe(false);
  });
});
