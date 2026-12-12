import { weekdayOf } from "./arrival";
import { chanceAt, type Chance, type ChanceOptions } from "./chance";
import { distanceKm, type LatLng } from "./geo";
import { typicalAt, type Profile } from "./history-profile";
import type { Parking } from "./parkings.schema";
import { COMFORTABLE_SPACES, MIN_CHANCE } from "./recommend";

// The best garage for a later arrival: the live count says nothing about
// Saturday 14:00, so this asks this site's own measurements instead. The
// nearest garage with a good chance of a space at that hour on days like
// that one (lib/chance.ts), plus a plan B.
//
// A pattern saved before the archive kept each day separately (profile
// version 1) has no chance to offer; then the rule is the old one: the
// nearest garage that usually has comfortable room.

export type PlannedPick = { parking: Parking; km: number; free: number; chance: Chance | null };
export type PlannedPassReason = "usuallyFull" | "noPattern";

export type PlannedSuggestion = {
  best: PlannedPick;
  // The nearest garage, when it isn't the one we suggest.
  passedOver: { parking: Parking; km: number; reason: PlannedPassReason } | null;
  runnerUp: PlannedPick | null;
};

// An hour counts only when it was measured on at least this many days.
export const PLAN_MIN_DAYS = 2;

// What is known about one garage at that hour: the chance when the archive
// has it, otherwise the usual count.
function outlook(profile: Profile | null, id: string, date: string, hour: number, options: ChanceOptions) {
  const chance = chanceAt(profile, id, date, hour, options);
  if (chance) {
    return {
      known: chance.days >= PLAN_MIN_DAYS,
      good: chance.probability >= MIN_CHANCE,
      free: chance.expectedFree,
      chance,
    };
  }
  const typical = typicalAt(profile, id, weekdayOf(date), hour);
  const known = typical !== null && typical.days >= PLAN_MIN_DAYS;
  return {
    known,
    good: known && typical.free >= COMFORTABLE_SPACES,
    free: typical?.free ?? 0,
    chance: null,
  };
}

export function suggestGarageAt(
  parkings: Parking[],
  origin: LatLng,
  profile: Profile | null,
  date: string,
  hour: number,
  options: ChanceOptions = {},
): PlannedSuggestion | null {
  const byDistance = parkings
    .filter((p) => p.lat !== null && p.lng !== null)
    .map((p) => ({ parking: p, km: distanceKm(origin, { lat: p.lat!, lng: p.lng! }) }))
    .sort((a, b) => a.km - b.km);

  let passedOver: PlannedSuggestion["passedOver"] = null;
  let best: PlannedPick | null = null;
  for (const { parking, km } of byDistance) {
    const { known, good, free, chance } = outlook(profile, parking.id, date, hour, options);
    if (known && good) {
      const pick = { parking, km, free, chance };
      if (best) return { best, passedOver, runnerUp: pick };
      best = pick;
      continue;
    }
    if (best) continue;
    passedOver ??= { parking, km, reason: known ? "usuallyFull" : "noPattern" };
  }
  return best ? { best, passedOver, runnerUp: null } : null;
}

// Whether the pattern knows any garage at that hour well enough to say
// something: without that, "no garage usually has room" would be a guess.
// Only garages the planner can place on the map count, as in suggestGarageAt.
export function hasPatternAt(
  parkings: Parking[],
  profile: Profile | null,
  date: string,
  hour: number,
): boolean {
  return parkings.some(
    (parking) =>
      parking.lat !== null &&
      parking.lng !== null &&
      outlook(profile, parking.id, date, hour, {}).known,
  );
}
