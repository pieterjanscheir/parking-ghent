import { distanceKm, type LatLng } from "./geo";
import { typicalAt, type Profile } from "./history-profile";
import type { Parking } from "./parkings.schema";
import { COMFORTABLE_SPACES } from "./recommend";

// The best garage for a later arrival: the live count says nothing about
// Saturday 14:00, so this asks this site's own weekly pattern instead
// (lib/history-profile.ts). Same rule as suggestGarage: the nearest garage
// that usually has comfortable room at that hour, plus a plan B.

export type PlannedPick = { parking: Parking; km: number; free: number };
export type PlannedPassReason = "usuallyFull" | "noPattern";

export type PlannedSuggestion = {
  best: PlannedPick;
  // The nearest garage, when it isn't the one we suggest.
  passedOver: { parking: Parking; km: number; reason: PlannedPassReason } | null;
  runnerUp: PlannedPick | null;
};

// An hour counts only when it was measured on at least this many days.
export const PLAN_MIN_DAYS = 2;

export function suggestGarageAt(
  parkings: Parking[],
  origin: LatLng,
  profile: Profile | null,
  weekday: number,
  hour: number,
): PlannedSuggestion | null {
  const byDistance = parkings
    .filter((p) => p.lat !== null && p.lng !== null)
    .map((p) => ({ parking: p, km: distanceKm(origin, { lat: p.lat!, lng: p.lng! }) }))
    .sort((a, b) => a.km - b.km);

  let passedOver: PlannedSuggestion["passedOver"] = null;
  let best: PlannedPick | null = null;
  for (const { parking, km } of byDistance) {
    const typical = typicalAt(profile, parking.id, weekday, hour);
    const known = typical !== null && typical.days >= PLAN_MIN_DAYS;
    if (known && typical.free >= COMFORTABLE_SPACES) {
      const pick = { parking, km, free: typical.free };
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
  weekday: number,
  hour: number,
): boolean {
  return parkings.some((parking) => {
    if (parking.lat === null || parking.lng === null) return false;
    const typical = typicalAt(profile, parking.id, weekday, hour);
    return typical !== null && typical.days >= PLAN_MIN_DAYS;
  });
}
