import { describe, expect, it } from "vitest";
import { averageDailyKm, dueState, nextServiceDue, projectedKm, reminderToSend, serviceInterval } from "./service-due";
import { DAY_MS } from "./time";

const T0 = Date.UTC(2026, 0, 10);

describe("service due", () => {
  it("averages km per day between first and last readings", () => {
    expect(averageDailyKm([{ at: T0, km: 10000 }, { at: T0 + 100 * DAY_MS, km: 13000 }], 30)).toBe(30);
    expect(averageDailyKm([{ at: T0, km: 10000 }], 30)).toBe(30);
    expect(averageDailyKm([{ at: T0, km: 10000 }, { at: T0 + 3 * DAY_MS, km: 10500 }], 30)).toBe(30);
    expect(averageDailyKm([{ at: T0, km: 10000 }, { at: T0 + 10 * DAY_MS, km: 9000 }], 25)).toBe(25);
  });

  it("uses the km limit when the vehicle runs a lot", () => {
    const d = nextServiceDue({ serviceAt: T0, odometerKm: 40000, interval: { km: 10000, months: 12 }, avgDailyKm: 50 });
    expect(d.basis).toBe("km");
    expect(d.dueKm).toBe(50000);
    expect(d.dueAt).toBe(T0 + 200 * DAY_MS);
  });

  it("uses the calendar limit when the vehicle runs little", () => {
    const d = nextServiceDue({ serviceAt: T0, odometerKm: 40000, interval: { km: 10000, months: 12 }, avgDailyKm: 10 });
    expect(d.basis).toBe("date");
    expect(d.dueAt).toBe(Date.UTC(2027, 0, 10));
  });

  it("gives bikes a bike interval, never the longer one meant for cars", () => {
    expect(serviceInterval("car", { km: 10000, months: 12 })).toEqual({ km: 10000, months: 12 });
    expect(serviceInterval("bike", { km: 10000, months: 12 })).toEqual({ km: 3000, months: 3 });
    // A garage that set a shorter interval keeps it.
    expect(serviceInterval("bike", { km: 2500, months: 2 })).toEqual({ km: 2500, months: 2 });
  });

  it("projects the odometer forward", () => {
    expect(projectedKm({ at: T0, km: 1000 }, 30, T0 + 10 * DAY_MS)).toBe(1300);
  });

  it("classifies due state", () => {
    expect(dueState(T0 + 20 * DAY_MS, T0)).toBe("later");
    expect(dueState(T0 + 10 * DAY_MS, T0)).toBe("due_soon");
    expect(dueState(T0 + 2 * DAY_MS, T0)).toBe("due_now");
    expect(dueState(T0 - DAY_MS, T0)).toBe("overdue");
  });

  it("sends each reminder step once and skips stale steps", () => {
    const due = T0 + 10 * DAY_MS;
    expect(reminderToSend(due, T0, [])).toBe("15d");
    expect(reminderToSend(due, T0, ["15d"])).toBeNull();
    expect(reminderToSend(due, due - DAY_MS, ["15d"])).toBe("3d");
    expect(reminderToSend(due, due + DAY_MS, [])).toBe("overdue");
    expect(reminderToSend(due, due + DAY_MS, ["overdue"])).toBeNull();
    expect(reminderToSend(T0 + 40 * DAY_MS, T0, [])).toBeNull();
  });
});
