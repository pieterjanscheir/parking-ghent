import type { LatLng } from "./geo";

// How many street parking spaces a visitor may use near a destination, from
// the city's inventory of every marked space. There is no live count: this
// says how much street parking there is, not how much is free.
//
// Asked by the visitor's browser straight from the city's open data portal,
// like the pay machines — see lib/shared-bikes.ts for why. The portal adds
// them up, so the answer is a handful of numbers, not 33,000 records.
const DATASET =
  "https://gent.opendatasoft.com/api/explore/v2.1/catalog/datasets/straatparkeerplaatsen-gent/records";

export const STREET_SPACES_RADIUS_M = 300;

// The city's parking regimes ("pregime"), from the dataset's attachment:
// 0 blue zone (disc), 1–4 the red, orange, yellow and green paid zones,
// 5 free parking. The rest aren't for visitors: 6 residents only,
// 7 time windows (markets, loading, taxis), 8 reserved (disabled spaces,
// car sharing, deliveries, …).
const FOR_VISITORS = ["0", "1", "2", "3", "4", "5"];
const FREE = "5";
const DISC = "0";

export type StreetSpaces = {
  // Spaces a visitor may use, paid or free.
  total: number;
  // Of those, free of charge (no zone, no disc).
  free: number;
  // Of those, free with a parking disc for a limited time (blue zone).
  disc: number;
};

export function streetSpacesUrl(point: LatLng): string {
  const where =
    `within_distance(geo_point_2d, geom'POINT(${point.lng.toFixed(5)} ${point.lat.toFixed(5)})', ${STREET_SPACES_RADIUS_M}m)` +
    ` and pregime in (${FOR_VISITORS.map((r) => `'${r}'`).join(",")})`;
  const params = new URLSearchParams({
    select: "pregime, sum(capaciteit) as spaces",
    group_by: "pregime",
    where,
    limit: "20",
  });
  return `${DATASET}?${params}`;
}

// null when the answer can't be read. Zero spaces is an answer: a
// destination with no street parking for visitors nearby.
export function summarizeStreetSpaces(json: unknown): StreetSpaces | null {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return null;
  let total = 0;
  let free = 0;
  let disc = 0;
  for (const row of results as Record<string, unknown>[]) {
    if (typeof row !== "object" || row === null) continue;
    const regime = String(row.pregime ?? "");
    if (!FOR_VISITORS.includes(regime)) continue;
    const spaces = Number(row.spaces);
    if (!Number.isFinite(spaces) || spaces <= 0) continue;
    total += Math.round(spaces);
    if (regime === FREE) free += Math.round(spaces);
    if (regime === DISC) disc += Math.round(spaces);
  }
  return { total, free, disc };
}
