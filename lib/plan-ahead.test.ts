import { describe, expect, it } from "vitest";
import { SLOT_COUNT, slotOf, type Profile } from "./history-profile";
import type { Parking } from "./parkings.schema";
import { hasPatternAt, suggestGarageAt } from "./plan-ahead";

const SAT = 5;
// An ordinary Saturday (no event in lib/city-calendar.ts).
const SAT_DATE = "2026-11-28";
const ORIGIN = { lat: 51.0527, lng: 3.7215 };

// Only the fields the planner reads; the rest of a Parking doesn't matter here.
const garage = (id: string, lat: number) => ({ id, name: id, lat, lng: 3.7215 }) as unknown as Parking;
const NEAR = garage("near", 51.053);
const MID = garage("mid", 51.056);
const FAR = garage("far", 51.06);

// usual free spaces at Saturday 14:00 per garage: [free, days].
function profile(at14: Record<string, [number, number]>): Profile {
  const garages: Profile["garages"] = {};
  for (const [id, [free, days]] of Object.entries(at14)) {
    const f: (number | null)[] = Array(SLOT_COUNT).fill(null);
    const n: number[] = Array(SLOT_COUNT).fill(0);
    f[slotOf(SAT, 14)] = free;
    n[slotOf(SAT, 14)] = days;
    garages[id] = { c: 400, f, n };
  }
  return { v: 1, builtAt: 0, from: "2026-11-19", to: "2026-12-10", garages };
}

describe("suggestGarageAt", () => {
  it("picks the nearest garage that usually has room, with a plan B", () => {
    const p = profile({ near: [120, 3], mid: [80, 3], far: [300, 3] });
    const s = suggestGarageAt([FAR, MID, NEAR], ORIGIN, p, SAT_DATE, 14);
    expect(s?.best).toMatchObject({ parking: { id: "near" }, free: 120 });
    expect(s?.runnerUp).toMatchObject({ parking: { id: "mid" }, free: 80 });
    expect(s?.passedOver).toBeNull();
  });

  it("explains why the nearest one is passed over", () => {
    const full = suggestGarageAt([NEAR, MID, FAR], ORIGIN, profile({ near: [3, 3], mid: [80, 3] }), SAT_DATE, 14);
    expect(full?.best.parking.id).toBe("mid");
    expect(full?.passedOver).toMatchObject({ parking: { id: "near" }, reason: "usuallyFull" });
    expect(full?.runnerUp).toBeNull();

    const unknown = suggestGarageAt([NEAR, MID], ORIGIN, profile({ near: [200, 1], mid: [80, 3] }), SAT_DATE, 14);
    expect(unknown?.passedOver).toMatchObject({ parking: { id: "near" }, reason: "noPattern" });
  });

  it("is null when no garage usually has room, or there is no pattern", () => {
    expect(suggestGarageAt([NEAR, MID], ORIGIN, profile({ near: [0, 3], mid: [5, 3] }), SAT_DATE, 14)).toBeNull();
    expect(suggestGarageAt([NEAR, MID], ORIGIN, null, SAT_DATE, 14)).toBeNull();
  });
});

describe("hasPatternAt", () => {
  it("tells a measured full hour from an unmeasured one", () => {
    expect(hasPatternAt([NEAR], profile({ near: [3, 3] }), SAT_DATE, 14)).toBe(true);
    expect(hasPatternAt([NEAR], profile({ near: [3, 1] }), SAT_DATE, 14)).toBe(false);
    expect(hasPatternAt([NEAR], profile({}), SAT_DATE, 14)).toBe(false);
    expect(hasPatternAt([NEAR], null, SAT_DATE, 14)).toBe(false);
  });

  it("ignores a garage the planner can't place", () => {
    const nowhere = { id: "nowhere", name: "nowhere", lat: null, lng: null } as unknown as Parking;
    expect(hasPatternAt([nowhere], profile({ nowhere: [200, 3] }), SAT_DATE, 14)).toBe(false);
  });
});
