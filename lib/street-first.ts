import type { StreetSpaces } from "./street-spaces";

// "Should I just park on the street?" The best-choice card leads with a
// garage, but a garage is the wrong answer when there is street parking at
// the door and the garage is a long walk away, or when that street parking
// costs nothing. Then the street comes first and the garage becomes the
// fallback for when the street is full.
//
// - "free": free street spaces (no zone, or a blue zone with a disc) near
//   the destination. Why pay for a garage, let alone walk from one?
// - "far": only paid street spaces, but the garage with room is further
//   than a comfortable walk.
// - "noGarage": street spaces, and no garage has comfortable room.
export type StreetFirstReason = "free" | "far" | "noGarage";

// Beyond this the garage is no longer "around the corner": about a
// 16-minute walk (see walkingMinutes).
export const LONG_WALK_KM = 1;

export function streetFirst({
  spaces,
  garageKm,
  carFree,
}: {
  // Street spaces for visitors near the destination; null while unknown.
  spaces: StreetSpaces | null;
  // The suggested garage's distance, or null when there is none.
  garageKm: number | null;
  // The destination is in the car-free area: you can't drive there. null
  // while unknown: then never the street, it might be car-free.
  carFree: boolean | null;
}): StreetFirstReason | null {
  if (carFree !== false || !spaces || spaces.total === 0) return null;
  if (spaces.free + spaces.disc > 0) return "free";
  if (garageKm === null) return "noGarage";
  if (garageKm > LONG_WALK_KM) return "far";
  return null;
}
