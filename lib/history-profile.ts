import { z } from "zod";
import type { Snapshot } from "./history-archive";

// What a garage usually looks like at a given hour of the week, worked out
// from our own archive (lib/history-archive.ts): "on Thursdays around 18:00
// there are usually about 210 spaces free".
//
// This file is the arithmetic only, safe to use in the browser. Reading the
// archive and storing the result lives in lib/history-profile-store.ts.

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
const HOURS = 24;
// One value per hour of the week: Monday 00:00 first, Sunday 23:00 last.
export const SLOT_COUNT = WEEKDAYS.length * HOURS;

// A count that hasn't been updated for this long is a frozen feed, not a
// measurement (the same limit the live pages use for "stale").
const FROZEN_AFTER_S = 30 * 60;

// One day of one garage: a value per hour of the day (00:00 first), or null
// for an hour without readings. null for a day without any.
const DayHoursSchema = z.array(z.number().nullable()).length(HOURS).nullable();

const GarageProfileSchema = z.object({
  // Capacity at the most recent reading.
  c: z.number(),
  // Free spaces usually seen in each hour of the week, or null without data.
  f: z.array(z.number().nullable()).length(SLOT_COUNT),
  // How many different days each of those is based on.
  n: z.array(z.number()).length(SLOT_COUNT),
  // Version 2: every day separately, in the order of `days` on the profile.
  // `a` is the hour's average, `m` the fewest free spaces seen in it. The
  // chance of finding a space (lib/chance.ts) is worked out from these: how
  // often there was room, on days like the one asked about.
  a: z.array(DayHoursSchema).optional(),
  m: z.array(DayHoursSchema).optional(),
});

export const ProfileSchema = z.object({
  // 1: the weekly pattern only. 2: also every day separately (`days`, and
  // `a` / `m` per garage). Pages read both, so a version 1 file still works
  // until the nightly job replaces it.
  v: z.union([z.literal(1), z.literal(2)]),
  // Version 2: the Ghent dates that `a` and `m` follow, oldest first.
  days: z.array(z.string()).optional(),
  // When it was worked out (epoch seconds).
  builtAt: z.number(),
  // First and last day with readings, as dates in Ghent ("2026-11-19").
  from: z.string().nullable(),
  to: z.string().nullable(),
  garages: z.record(z.string(), GarageProfileSchema),
});

export type Profile = z.infer<typeof ProfileSchema>;

const ghentParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

// Where a moment falls in the week, by the clocks in Ghent: the patterns
// follow people's days there, not UTC.
export function ghentHour(ms: number): { weekday: number; hour: number; date: string } {
  const parts = ghentParts.formatToParts(ms);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: WEEKDAY_INDEX[get("weekday")] ?? 0,
    hour: Number(get("hour")),
    date: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

export const slotOf = (weekday: number, hour: number) => weekday * HOURS + hour;

// How much a day counts, by its age: half as much every three weeks. Parking
// follows the season (December is busier than November), so last week says
// more about next week than a month ago does.
export const HALF_LIFE_DAYS = 21;
export const recencyWeight = (ageDays: number) => 0.5 ** (Math.max(0, ageDays) / HALF_LIFE_DAYS);

// The value in the middle by weight: half the weight is at or below it.
export function weightedMedian(samples: { value: number; weight: number }[]): number {
  const sorted = samples.filter((s) => s.weight > 0).sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, s) => sum + s.weight, 0);
  let seen = 0;
  for (const s of sorted) {
    seen += s.weight;
    // Within rounding of exactly half: between this value and the next.
    if (Math.abs(seen - total / 2) < 1e-9) {
      const next = sorted[sorted.indexOf(s) + 1];
      return next ? (s.value + next.value) / 2 : s.value;
    }
    if (seen > total / 2) return s.value;
  }
  return NaN;
}

const DAY_MS = 24 * 60 * 60_000;
const ageInDays = (date: string, today: string) =>
  Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY_MS);

// Works the pattern out from raw snapshots. Each day counts once per hour
// (the average of that hour's readings), and the usual value is the median
// over the days: one football night doesn't shift "a typical Thursday". The
// median is weighted by age (recencyWeight), so the pattern follows the
// season. Every day is also kept separately, for the chance of a space.
export function buildProfile(snapshots: Snapshot[], now: number): Profile {
  // garage → slot → Ghent date → that hour's readings.
  const readings = new Map<string, Map<number, Map<string, number[]>>>();
  const capacity = new Map<string, { at: number; c: number }>();
  let from: string | null = null;
  let to: string | null = null;

  for (const snapshot of snapshots) {
    const { weekday, hour, date } = ghentHour(snapshot.t * 1000);
    const slot = slotOf(weekday, hour);
    for (const [id, reading] of Object.entries(snapshot.g)) {
      // No count, a closed garage, or a count the feed stopped updating.
      if (reading.f === null || reading.o === 0) continue;
      if (reading.u !== null && snapshot.t - reading.u > FROZEN_AFTER_S) continue;
      let slots = readings.get(id);
      if (!slots) readings.set(id, (slots = new Map()));
      let days = slots.get(slot);
      if (!days) slots.set(slot, (days = new Map()));
      const values = days.get(date);
      if (values) values.push(reading.f);
      else days.set(date, [reading.f]);
      const known = capacity.get(id);
      if (!known || snapshot.t >= known.at) capacity.set(id, { at: snapshot.t, c: reading.c });
      if (from === null || date < from) from = date;
      if (to === null || date > to) to = date;
    }
  }

  const today = ghentHour(now).date;
  const allDays = new Set<string>();
  for (const slots of readings.values()) {
    for (const days of slots.values()) for (const date of days.keys()) allDays.add(date);
  }
  const dayList = [...allDays].sort();
  const dayIndex = new Map(dayList.map((date, index) => [date, index]));

  const garages: Profile["garages"] = {};
  for (const [id, slots] of readings) {
    const f: (number | null)[] = Array(SLOT_COUNT).fill(null);
    const n: number[] = Array(SLOT_COUNT).fill(0);
    const a: ((number | null)[] | null)[] = dayList.map(() => null);
    const m: ((number | null)[] | null)[] = dayList.map(() => null);
    for (const [slot, days] of slots) {
      const hour = slot % HOURS;
      const samples: { value: number; weight: number }[] = [];
      for (const [date, values] of days) {
        const average = values.reduce((sum, value) => sum + value, 0) / values.length;
        samples.push({ value: average, weight: recencyWeight(ageInDays(date, today)) });
        const index = dayIndex.get(date)!;
        (a[index] ??= Array(HOURS).fill(null))[hour] = Math.round(average);
        (m[index] ??= Array(HOURS).fill(null))[hour] = Math.min(...values);
      }
      f[slot] = Math.round(weightedMedian(samples));
      n[slot] = samples.length;
    }
    garages[id] = { c: capacity.get(id)?.c ?? 0, f, n, a, m };
  }
  return { v: 2, builtAt: Math.floor(now / 1000), from, to, days: dayList, garages };
}

export function parseProfile(text: string): Profile | null {
  try {
    const parsed = ProfileSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type Typical = {
  hour: number;
  // Free spaces usually seen in this hour.
  free: number;
  // How many different days that is based on.
  days: number;
};

export function typicalAt(
  profile: Profile | null,
  garageId: string,
  weekday: number,
  hour: number,
): Typical | null {
  const garage = profile?.garages[garageId];
  const slot = slotOf(weekday, hour);
  const free = garage?.f[slot] ?? null;
  return garage && free !== null ? { hour, free, days: garage.n[slot] } : null;
}

// The hours of one day of the week that have data, in order.
export function typicalDay(profile: Profile | null, garageId: string, weekday: number): Typical[] {
  const hours: Typical[] = [];
  for (let hour = 0; hour < HOURS; hour++) {
    const typical = typicalAt(profile, garageId, weekday, hour);
    if (typical) hours.push(typical);
  }
  return hours;
}

// The hours when people actually park: a garage is always empty at 04:00,
// which is no help to anyone choosing when to come.
const DAYTIME = { from: 7, to: 22 };

// When a day usually has the most and the least room, among daytime hours.
// null with fewer than three such hours: no pattern to speak of yet.
export function quietAndBusy(hours: Typical[]): { quietest: Typical; busiest: Typical } | null {
  const daytime = hours.filter((h) => h.hour >= DAYTIME.from && h.hour <= DAYTIME.to);
  if (daytime.length < 3) return null;
  let quietest = daytime[0];
  let busiest = daytime[0];
  for (const hour of daytime) {
    if (hour.free > quietest.free) quietest = hour;
    if (hour.free < busiest.free) busiest = hour;
  }
  return quietest.free === busiest.free ? null : { quietest, busiest };
}

// A garage that has room now but usually runs out of it later today: "usually
// full by 11:00". Looks at the next `withinHours` hours of today in Ghent and
// returns the first one whose usual count is below `below` free spaces,
// counting only hours seen on at least `minDays` days. null when there is no
// such hour, or when this very hour usually is already that tight: the live
// count says there is room, so today isn't a typical day and the pattern
// shouldn't argue with it.
export function usuallyFullBy(
  profile: Profile | null,
  garageId: string,
  now: number,
  { below, minDays = 2, withinHours = 4 }: { below: number; minDays?: number; withinHours?: number },
): Typical | null {
  if (!profile?.garages[garageId]) return null;
  const { weekday, hour } = ghentHour(now);
  const thisHour = typicalAt(profile, garageId, weekday, hour);
  if (thisHour && thisHour.days >= minDays && thisHour.free < below) return null;
  const last = Math.min(HOURS - 1, hour + withinHours);
  for (let next = hour + 1; next <= last; next++) {
    const typical = typicalAt(profile, garageId, weekday, next);
    if (typical && typical.days >= minDays && typical.free < below) return typical;
  }
  return null;
}
