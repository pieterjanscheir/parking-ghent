import { describe, expect, it } from "vitest";
import { SLOT_COUNT, slotOf, usuallyFullBy, type Profile } from "./history-profile";

// Saturday 12 December 2026, 09:20 in Ghent (08:20 UTC).
const SAT_0920 = Date.UTC(2026, 11, 12, 8, 20);
const SAT = 5;

// A profile for one garage: `hours` maps an hour on Saturday to [free, days].
function profile(hours: Record<number, [number, number]>): Profile {
  const f: (number | null)[] = Array(SLOT_COUNT).fill(null);
  const n: number[] = Array(SLOT_COUNT).fill(0);
  for (const [hour, [free, days]] of Object.entries(hours)) {
    f[slotOf(SAT, Number(hour))] = free;
    n[slotOf(SAT, Number(hour))] = days;
  }
  return { v: 1, builtAt: 0, from: "2026-11-19", to: "2026-12-10", garages: { mic: { c: 450, f, n } } };
}

const below = 10;

describe("usuallyFullBy", () => {
  it("finds the first hour later today that is usually full", () => {
    const p = profile({ 9: [120, 3], 10: [40, 3], 11: [4, 3], 12: [0, 3] });
    expect(usuallyFullBy(p, "mic", SAT_0920, { below })).toEqual({ hour: 11, free: 4, days: 3 });
  });

  it("says nothing when the garage usually keeps room", () => {
    const p = profile({ 9: [120, 3], 10: [90, 3], 11: [60, 3], 12: [50, 3] });
    expect(usuallyFullBy(p, "mic", SAT_0920, { below })).toBeNull();
  });

  it("ignores hours seen on too few days", () => {
    const p = profile({ 9: [120, 3], 10: [2, 1] });
    expect(usuallyFullBy(p, "mic", SAT_0920, { below })).toBeNull();
  });

  it("only looks a few hours ahead", () => {
    const p = profile({ 9: [120, 3], 15: [0, 3] });
    expect(usuallyFullBy(p, "mic", SAT_0920, { below })).toBeNull();
    expect(usuallyFullBy(p, "mic", SAT_0920, { below, withinHours: 6 })).toMatchObject({ hour: 15 });
  });

  it("doesn't argue with the live count when this hour is usually full already", () => {
    const p = profile({ 9: [3, 3], 10: [0, 3] });
    expect(usuallyFullBy(p, "mic", SAT_0920, { below })).toBeNull();
  });

  it("is null without a profile or a pattern for the garage", () => {
    expect(usuallyFullBy(null, "mic", SAT_0920, { below })).toBeNull();
    expect(usuallyFullBy(profile({}), "other", SAT_0920, { below })).toBeNull();
  });
});
