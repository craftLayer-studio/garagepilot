import { describe, expect, it } from "vitest";
import { assertTransition, canTransition, jobNumber, nextStages, parseChecklist } from "./jobcard";

describe("job card", () => {
  it("allows the forward path and the extra-work loop", () => {
    expect(canTransition("checked_in", "inspection")).toBe(true);
    expect(canTransition("inspection", "awaiting_approval")).toBe(true);
    expect(canTransition("in_repair", "awaiting_approval")).toBe(true);
    expect(canTransition("in_repair", "ready")).toBe(true);
    expect(nextStages("delivered")).toEqual([]);
  });

  it("rejects skipping straight to delivery", () => {
    expect(canTransition("checked_in", "delivered")).toBe(false);
    expect(() => assertTransition("inspection", "delivered")).toThrow(/Cannot move/);
  });

  it("keeps only known checklist items and results", () => {
    const c = parseChecklist({ "Engine oil": "urgent", Battery: "bogus", Hacker: "ok" });
    expect(c["Engine oil"]).toBe("urgent");
    expect(c.Battery).toBe("na");
    expect("Hacker" in c).toBe(false);
  });

  it("formats job numbers in IST", () => {
    expect(jobNumber(7, Date.UTC(2026, 10, 30, 20))).toBe("GP-2612-0007");
  });
});
