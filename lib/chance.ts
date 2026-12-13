import { daysBetween } from "./arrival";
import { isStale } from "./freshness";
import { behavesLike, dayKindKey } from "./city-calendar";
import type { Trend } from "./forecast";
import { ghentHour, recencyWeight, weightedMedian, type Profile } from "./history-profile";

// "Will I find a space?" as a chance, with an honest confidence next to it.
//
// The weekly pattern (lib/history-profile.ts) says what a garage *usually*
// looks like, which reads the same whether there was room on 3 of 3 Fridays
// or on 2 of them by a whisker. Here every comparable day counts separately:
//
//  - Comparable: the same day of the week (a public holiday counts as a
//    Sunday), from the archive's last six weeks.
//  - Weighted: recent days count more (recencyWeight), and so do days of the
//    same kind (lib/city-calendar.ts): for a Christmas-market Saturday, other
//    Christmas-market Saturdays count most, ordinary ones a little.
//  - Adjusted for today: when the garages are busier than usual right now, a
//    plan for later today shifts by the same factor, fading over the hours
//    (busyness below). That catches what no calendar knows about: a match,
//    rain, a first frost.
//
// The chance is the weighted share of those days on which the garage still
// had `need` free spaces at its tightest moment of that hour, pulled a little
// towards 50% when there are few days (a day or two prove little).
//
// The confidence says how far to trust it: how many days it is based on,
// whether any of them were the same kind of special day, and whether the
// answer was clear-cut or a coin toss.

export type Confidence = "high" | "medium" | "low";
// Why the confidence isn't high: too few comparable days, none of the same
// kind of special day, or days that disagree.
export type ConfidenceReason = "fewDays" | "noSimilarDays" | "variable";

export type Chance = {
  // 0…1: how likely there are at least `need` free spaces.
  probability: number;
  // Free spaces usually seen at that hour on comparable days (after the
  // adjustment for today), rounded.
  expectedFree: number;
  confidence: Confidence;
  reason: ConfidenceReason | null;
  // How many comparable days it is based on.
  days: number;
  // Of those, how many were the same kind of special day (only counted when
  // the day asked about is one).
  similarDays: number;
  // The kind of day asked about (dayKindKey), "" for an ordinary one.
  kind: string;
};

// Below this many free spaces a garage counts as "no room" (the same margin
// as COMFORTABLE_SPACES in lib/recommend.ts: counts lag, others are looking).
export const NEED_SPACES = 10;

// Weight of a day of another kind than the one asked about.
const OTHER_KIND_WEIGHT = 0.3;
// Weight of a day sharing some, not all, of its kinds.
const PARTLY_SAME_KIND_WEIGHT = 0.6;
// Pseudo-days at 50%: with two days the chance can't be 0% or 100%.
const PRIOR_DAYS = 1;
// The busy-day adjustment halves about every three hours ahead.
const BUSY_FADE_HOURS = 4;

type Sample = { value: number; average: number; weight: number; sameKind: boolean };

function kindWeight(target: string, other: string): number {
  if (target === other) return 1;
  if (target && other) {
    const kinds = new Set(other.split("+"));
    if (target.split("+").some((kind) => kinds.has(kind))) return PARTLY_SAME_KIND_WEIGHT;
  }
  return OTHER_KIND_WEIGHT;
}

// Every earlier day like `date`, with that day's reading at `hour`.
function comparableDays(profile: Profile, garageId: string, date: string, hour: number): Sample[] {
  const garage = profile.garages[garageId];
  if (!garage?.m || !garage.a || !profile.days) return [];
  const weekday = behavesLike(date);
  const kind = dayKindKey(date, hour);
  const samples: Sample[] = [];
  profile.days.forEach((day, index) => {
    // Only whole days before the one asked about.
    if (day >= date || behavesLike(day) !== weekday) return;
    const value = garage.m?.[index]?.[hour];
    const average = garage.a?.[index]?.[hour];
    if (value === null || value === undefined || average === null || average === undefined) return;
    const other = dayKindKey(day, hour);
    samples.push({
      value,
      average,
      weight: recencyWeight(daysBetween(day, date)) * kindWeight(kind, other),
      sameKind: kind !== "" && other === kind,
    });
  });
  return samples;
}

// Free spaces after the busy-day adjustment: occupancy scaled by `factor`.
const adjust = (free: number, capacity: number, factor: number) =>
  factor === 1 || capacity <= 0
    ? free
    : Math.max(0, capacity - Math.min(capacity, (capacity - free) * factor));

export type ChanceOptions = {
  need?: number;
  // How much busier than usual the garages are right now (see busyness), and
  // when that was measured. Applied only to later today.
  busy?: { ratio: number; now: number } | null;
};

export function chanceAt(
  profile: Profile | null,
  garageId: string,
  date: string,
  hour: number,
  { need = NEED_SPACES, busy = null }: ChanceOptions = {},
): Chance | null {
  if (!profile) return null;
  const samples = comparableDays(profile, garageId, date, hour);
  if (samples.length === 0) return null;
  const capacity = profile.garages[garageId].c;

  let factor = 1;
  if (busy) {
    const at = ghentHour(busy.now);
    const hoursAhead = hour - at.hour;
    if (at.date === date && hoursAhead >= 0) {
      factor = 1 + (busy.ratio - 1) * Math.exp(-hoursAhead / BUSY_FADE_HOURS);
    }
  }

  let total = 0;
  let room = 0;
  for (const s of samples) {
    total += s.weight;
    if (adjust(s.value, capacity, factor) >= need) room += s.weight;
  }
  // The number of days the weights add up to: four days of which three are
  // a month old count for less than four from the last fortnight.
  const effective = total ** 2 / samples.reduce((sum, s) => sum + s.weight ** 2, 0);
  const probability = ((room / total) * effective + PRIOR_DAYS / 2) / (effective + PRIOR_DAYS);
  const expectedFree = Math.round(
    weightedMedian(samples.map((s) => ({ value: adjust(s.average, capacity, factor), weight: s.weight }))),
  );

  const kind = dayKindKey(date, hour);
  const days = samples.length;
  const similarDays = samples.filter((s) => s.sameKind).length;
  const clearCut = probability >= 0.8 || probability <= 0.2;

  let reason: ConfidenceReason | null = null;
  let confidence: Confidence = "high";
  if (days < 2 || effective < 1.5) [reason, confidence] = ["fewDays", "low"];
  else if (kind !== "" && similarDays === 0) [reason, confidence] = ["noSimilarDays", "low"];
  else if (!clearCut) [reason, confidence] = ["variable", "medium"];
  else if (effective < 3 || (kind !== "" && similarDays < 2)) [reason, confidence] = ["fewDays", "medium"];

  return { probability, expectedFree, confidence, reason, days, similarDays, kind };
}

// ---- Busier than usual? ------------------------------------------------------

export type Busyness = {
  // Cars parked now ÷ cars usually parked at this hour on days like today,
  // over the garages that can be compared. 1.2 = 20% busier than usual.
  ratio: number;
  garages: number;
};

type LiveCount = {
  id: string;
  isOpen: boolean;
  hasLiveData: boolean;
  freeSpaces: number;
  totalSpaces: number;
  lastUpdatedAt: number | null;
};

// Only hours when people park: at 06:00 a few cars more is a big ratio of
// almost nothing.
const BUSY_HOURS = { from: 8, to: 21 };
const BUSY_MIN_GARAGES = 3;
// Usual occupancy below this (cars, summed) is too little to compare.
const BUSY_MIN_CARS = 100;
const BUSY_CLAMP = { lo: 0.6, hi: 1.6 };

// How today compares with comparable days, right now, over all garages with
// a live, current count: the city's garages fill together, so pooling them gives a
// steadier figure than any one garage.
export function busyness(
  profile: Profile | null,
  parkings: LiveCount[],
  now: number,
): Busyness | null {
  if (!profile) return null;
  const { date, hour } = ghentHour(now);
  if (hour < BUSY_HOURS.from || hour > BUSY_HOURS.to) return null;
  let usual = 0;
  let actual = 0;
  let garages = 0;
  for (const p of parkings) {
    // A stale count says nothing about now, and would skew the pooled ratio.
    if (!p.isOpen || !p.hasLiveData || p.totalSpaces <= 0 || isStale(p, now)) continue;
    const samples = comparableDays(profile, p.id, date, hour);
    if (samples.length < 2) continue;
    const usualFree = weightedMedian(samples.map((s) => ({ value: s.average, weight: s.weight })));
    usual += Math.max(0, p.totalSpaces - usualFree);
    actual += Math.max(0, p.totalSpaces - p.freeSpaces);
    garages++;
  }
  if (garages < BUSY_MIN_GARAGES || usual < BUSY_MIN_CARS) return null;
  const ratio = Math.min(BUSY_CLAMP.hi, Math.max(BUSY_CLAMP.lo, actual / usual));
  return { ratio, garages };
}

// ---- Right now ------------------------------------------------------------

// How far ahead "now" looks: about the drive in and the search for the
// entrance (FULL_SOON_MINUTES in lib/recommend.ts).
const ARRIVE_IN_MINUTES = 30;
// Share of the live forecast in the blend; the rest is the pattern.
const LIVE_WEIGHT = 0.7;

// Standard normal cumulative distribution (Abramowitz–Stegun 7.1.26).
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

// The chance of a space for someone setting off now: the live forecast for
// half an hour from now (its 90% band, from this garage's own backtest, gives
// the spread), blended with the pattern for this hour when there is one.
export function chanceNow(
  parking: LiveCount,
  trend: Trend | undefined,
  profile: Profile | null,
  now: number,
  { need = NEED_SPACES, busy = null }: ChanceOptions = {},
): Chance | null {
  if (!parking.isOpen || !parking.hasLiveData) return null;
  const { date } = ghentHour(now);
  const arriveHour = ghentHour(now + ARRIVE_IN_MINUTES * 60_000);
  // Half past eleven at night plans for tomorrow's 00:00: no pattern.
  const pattern =
    arriveHour.date === date ? chanceAt(profile, parking.id, date, arriveHour.hour, { need, busy }) : null;

  // The series starts at the newest reading, which can be minutes old: pick
  // the point for half an hour from *now*. Past its end, use the count.
  const arriveAt = now + ARRIVE_IN_MINUTES * 60_000;
  const point = trend?.forecast.series.find((p) => p.timestamp >= arriveAt);
  let live: number;
  let liveFree: number;
  if (point) {
    // The band holds 90% of past errors: about ±1.645 standard deviations.
    const sigma = Math.max(1, (point.freeHi - point.freeLo) / 2 / 1.645);
    live = normalCdf((point.freeSpaces - need + 0.5) / sigma);
    liveFree = point.freeSpaces;
  } else {
    // No forecast: the count itself, with the spread garages usually move
    // in half an hour (a few percent of their size).
    const sigma = Math.max(3, parking.totalSpaces * 0.05);
    live = normalCdf((parking.freeSpaces - need + 0.5) / sigma);
    liveFree = parking.freeSpaces;
  }
  const probability = pattern ? LIVE_WEIGHT * live + (1 - LIVE_WEIGHT) * pattern.probability : live;

  const clearCut = probability >= 0.8 || probability <= 0.2;
  const trendConfidence = trend?.confidence ?? "low";
  let confidence: Confidence;
  let reason: ConfidenceReason | null;
  if (!clearCut) {
    confidence = trendConfidence === "low" && !pattern ? "low" : "medium";
    reason = "variable";
  } else if (trendConfidence === "high" || (pattern && pattern.confidence !== "low")) {
    confidence = "high";
    reason = null;
  } else {
    confidence = "medium";
    reason = "fewDays";
  }
  return {
    probability,
    expectedFree: liveFree,
    confidence,
    reason,
    days: pattern?.days ?? 0,
    similarDays: pattern?.similarDays ?? 0,
    kind: dayKindKey(date, arriveHour.date === date ? arriveHour.hour : undefined),
  };
}

// The chance as people read it: whole percents, never a flat 0% or 100%.
export const percent = (chance: Pick<Chance, "probability">) =>
  Math.min(97, Math.max(3, Math.round(chance.probability * 100)));

