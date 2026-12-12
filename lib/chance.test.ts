import { describe, expect, it } from "vitest";
import { busyness, chanceAt, chanceNow, percent } from "./chance";
import type { Trend } from "./forecast";
import type { Snapshot } from "./history-archive";
import { buildProfile } from "./history-profile";

// A moment in Ghent (winter time, UTC+1).
const ghent = (date: string, time: string) => Date.parse(`${date}T${time}:00+01:00`);
const CAPACITY = 400;

// One reading per garage at `time` (14:10 by default) on each date.
function profileOf(days: Record<string, Record<string, number>>, now = ghent("2026-12-18", "23:00"), time = "14:10") {
  const snapshots: Snapshot[] = Object.entries(days).map(([date, readings]) => {
    const t = Math.floor(ghent(date, time) / 1000);
    return {
      t,
      g: Object.fromEntries(
        Object.entries(readings).map(([id, f]) => [id, { f, c: CAPACITY, u: t - 60, o: 1 as const }]),
      ),
    };
  });
  return buildProfile(snapshots, now);
}

// Ordinary Saturdays (no event in lib/city-calendar.ts) and Saturdays with
// the Christmas market (3 December 2026 – 3 January 2027).
const ORDINARY = ["2026-11-14", "2026-11-21", "2026-11-28"];
const MARKET = ["2026-12-05", "2026-12-12"];

describe("chanceAt", () => {
  it("is high when every comparable day had room, and says how sure it is", () => {
    const profile = profileOf(Object.fromEntries(ORDINARY.map((d) => [d, { reep: 200 }])));
    const chance = chanceAt(profile, "reep", "2026-11-28", 14);
    // Only the days before the one asked about count.
    expect(chance).toMatchObject({ days: 2, kind: "" });
    expect(chance!.probability).toBeGreaterThan(0.6);
    expect(chance!.probability).toBeLessThan(1);

    const later = chanceAt(profile, "reep", "2026-12-26", 14);
    expect(later?.days).toBe(3);
  });

  it("is low when it was full on those days", () => {
    const profile = profileOf(Object.fromEntries(ORDINARY.map((d) => [d, { reep: 2 }])));
    const chance = chanceAt(profile, "reep", "2027-01-16", 14);
    expect(chance!.probability).toBeLessThan(0.3);
    expect(chance!.expectedFree).toBe(2);
  });

  it("compares a Christmas-market Saturday with other market Saturdays first", () => {
    // Plenty of room on ordinary Saturdays, full on market Saturdays.
    const profile = profileOf({
      ...Object.fromEntries(ORDINARY.map((d) => [d, { reep: 250 }])),
      ...Object.fromEntries(MARKET.map((d) => [d, { reep: 3 }])),
    });
    const chance = chanceAt(profile, "reep", "2026-12-19", 14)!;
    expect(chance.kind).toBe("christmasMarket");
    expect(chance.similarDays).toBe(2);
    expect(chance.probability).toBeLessThan(0.5);
    // An ordinary Saturday later on leans the other way.
    const ordinary = chanceAt(profile, "reep", "2027-01-16", 14)!;
    expect(ordinary.probability).toBeGreaterThan(chance.probability);
  });

  it("has low confidence for a special day it has never seen", () => {
    const profile = profileOf(Object.fromEntries(ORDINARY.map((d) => [d, { reep: 250 }])));
    const chance = chanceAt(profile, "reep", "2026-12-05", 14)!;
    expect(chance).toMatchObject({ kind: "christmasMarket", similarDays: 0, confidence: "low", reason: "noSimilarDays" });
  });

  it("has low confidence with a single day", () => {
    const profile = profileOf({ "2026-11-28": { reep: 250 } });
    expect(chanceAt(profile, "reep", "2026-12-26", 14)).toMatchObject({ days: 1, confidence: "low", reason: "fewDays" });
  });

  it("shifts a plan for later today when the garages are busier than usual", () => {
    // Usually 60 free of 400 (340 parked); 30% busier would be 442: full.
    const profile = profileOf(Object.fromEntries(ORDINARY.map((d) => [d, { reep: 60 }])));
    const now = ghent("2027-01-16", "13:30");
    const usual = chanceAt(profile, "reep", "2027-01-16", 14)!;
    const busy = chanceAt(profile, "reep", "2027-01-16", 14, { busy: { ratio: 1.3, now } })!;
    expect(busy.probability).toBeLessThan(usual.probability);
    expect(busy.expectedFree).toBeLessThan(usual.expectedFree);
    // A plan for another day isn't touched.
    const nextWeek = chanceAt(profile, "reep", "2027-01-23", 14, { busy: { ratio: 1.3, now } })!;
    expect(nextWeek.expectedFree).toBe(chanceAt(profile, "reep", "2027-01-23", 14)!.expectedFree);
  });

  it("counts a shopping Sunday only during its shopping hours", () => {
    // Ordinary Sundays in January 2027, then the shopping Sunday of 7 February.
    const sundays = ["2027-01-10", "2027-01-17", "2027-01-24"];
    const morning = profileOf(Object.fromEntries(sundays.map((d) => [d, { reep: 250 }])), ghent("2027-02-06", "23:00"), "09:10");
    const early = chanceAt(morning, "reep", "2027-02-07", 9)!;
    expect(early.kind).toBe("");
    expect(early.reason).not.toBe("noSimilarDays");
    const afternoon = profileOf(Object.fromEntries(sundays.map((d) => [d, { reep: 250 }])), ghent("2027-02-06", "23:00"));
    expect(chanceAt(afternoon, "reep", "2027-02-07", 14)).toMatchObject({ kind: "shoppingSunday", reason: "noSimilarDays" });
  });

  it("has nothing to say without per-day data", () => {
    const profile = profileOf({ "2026-11-28": { reep: 250 } });
    const v1 = { ...profile, v: 1 as const, days: undefined, garages: { reep: { ...profile.garages.reep, a: undefined, m: undefined } } };
    expect(chanceAt(v1, "reep", "2026-12-26", 14)).toBeNull();
    expect(chanceAt(null, "reep", "2026-12-26", 14)).toBeNull();
    expect(chanceAt(profile, "nowhere", "2026-12-26", 14)).toBeNull();
  });
});

const live = (id: string, freeSpaces: number) => ({
  id,
  isOpen: true,
  hasLiveData: true,
  freeSpaces,
  totalSpaces: CAPACITY,
  lastUpdatedAt: null as number | null,
});

describe("busyness", () => {
  const usual = { a: 200, b: 200, c: 200 }; // 200 parked in each
  const profile = profileOf(Object.fromEntries(ORDINARY.map((d) => [d, usual])));
  const now = ghent("2027-01-16", "14:20");

  it("compares the cars parked now with what is usual at this hour", () => {
    const result = busyness(profile, [live("a", 100), live("b", 100), live("c", 100)], now);
    // 900 parked instead of 600.
    expect(result).toEqual({ ratio: 1.5, garages: 3 });
  });

  it("leaves out garages whose count is stale", () => {
    const stale = { ...live("d", 0), lastUpdatedAt: now - 60 * 60_000 };
    const fresh = [live("a", 100), live("b", 100), live("c", 100)].map((p) => ({ ...p, lastUpdatedAt: now - 60_000 }));
    expect(busyness(profile, [...fresh, stale], now)).toEqual({ ratio: 1.5, garages: 3 });
    // Without the stale one there are too few to compare.
    expect(busyness(profile, [fresh[0], fresh[1], stale], now)).toBeNull();
  });

  it("needs enough garages, and daytime", () => {
    expect(busyness(profile, [live("a", 100), live("b", 100)], now)).toBeNull();
    expect(busyness(profile, [live("a", 100), live("b", 100), live("c", 100)], ghent("2027-01-16", "06:20"))).toBeNull();
    expect(busyness(null, [live("a", 100)], now)).toBeNull();
  });
});

describe("chanceNow", () => {
  const now = ghent("2027-01-16", "14:00");
  // A forecast whose point half an hour ahead is `free` within ±`band`.
  const trend = (free: number, band: number, confidence: Trend["confidence"] = "high") =>
    ({
      confidence,
      forecast: {
        series: [0, 30].map((m) => ({
          timestamp: now + m * 60_000,
          freeSpaces: free,
          freeLo: free - band,
          freeHi: free + band,
        })),
      },
    }) as unknown as Trend;

  it("reads the live forecast for half an hour from now", () => {
    expect(chanceNow(live("x", 80), trend(80, 10), null, now)!.probability).toBeGreaterThan(0.95);
    expect(chanceNow(live("x", 12), trend(4, 5), null, now)!.probability).toBeLessThan(0.15);
    // Right at the edge with a wide band: a coin toss, said plainly.
    const edge = chanceNow(live("x", 15), trend(10, 40), null, now)!;
    expect(edge.probability).toBeGreaterThan(0.4);
    expect(edge.probability).toBeLessThan(0.6);
    expect(edge.reason).toBe("variable");
  });

  it("looks half an hour ahead of now, not of an older reading", () => {
    // The newest reading is 20 minutes old: the series runs from then.
    const at = (m: number, free: number) => ({ timestamp: now - 20 * 60_000 + m * 60_000, freeSpaces: free, freeLo: free - 2, freeHi: free + 2 });
    const old = { confidence: "high", forecast: { series: [at(0, 100), at(30, 100), at(50, 2)] } } as unknown as Trend;
    const chance = chanceNow(live("x", 100), old, null, now)!;
    expect(chance.expectedFree).toBe(2);
    expect(chance.probability).toBeLessThan(0.1);
  });

  it("is nothing for a garage without a live count", () => {
    expect(chanceNow({ ...live("x", 80), hasLiveData: false }, undefined, null, now)).toBeNull();
  });

  it("blends in how comparable days went", () => {
    // Usually full at 14:00 on a Saturday.
    const profile = profileOf(Object.fromEntries(ORDINARY.map((d) => [d, { x: 1 }])));
    const withPattern = chanceNow(live("x", 30), trend(30, 10), profile, now)!;
    const without = chanceNow(live("x", 30), trend(30, 10), null, now)!;
    expect(withPattern.probability).toBeLessThan(without.probability);
    expect(withPattern.days).toBe(3);
  });
});

describe("percent", () => {
  it("never shows a flat 0% or 100%", () => {
    expect(percent({ probability: 1 })).toBe(97);
    expect(percent({ probability: 0 })).toBe(3);
    expect(percent({ probability: 0.854 })).toBe(85);
  });
});
