import { distanceKm, type LatLng } from "./geo";

// Shop & Go spots near a destination: street spaces where anyone may park
// free for up to 30 minutes (7–19 h, with a parking disc; check the sign).
// Handy for a quick stop, where a garage is overkill. The city publishes
// where they are, not whether they are taken.
//
// They come from the city's loading-bay dataset, which also holds bays for
// deliveries only (ptype 814); only Shop & Go spots (ptype 815) count.
//
// Asked by the visitor's browser straight from the city's open data portal,
// like the pay machines — see lib/shared-bikes.ts for why.
const DATASET =
  "https://gent.opendatasoft.com/api/explore/v2.1/catalog/datasets/laad-en-losplaatsen-gent/records";

export const SHOP_AND_GO_RADIUS_M = 300;
export const SHOP_AND_GO_MINUTES = 30;
const SHOP_AND_GO_PTYPE = 815;

export type ShopAndGo = {
  // Spaces within the radius, summed over all spots.
  spaces: number;
  // The nearest spot: where it is and how far, rounded to 10 m.
  nearest: LatLng & { metres: number };
};

export function shopAndGoUrl(point: LatLng): string {
  const where =
    `within_distance(geo_point_2d, geom'POINT(${point.lng.toFixed(5)} ${point.lat.toFixed(5)})', ${SHOP_AND_GO_RADIUS_M}m)` +
    ` and ptype = ${SHOP_AND_GO_PTYPE}`;
  const params = new URLSearchParams({
    limit: "100",
    select: "ptype,capaciteit,geo_point_2d",
    where,
  });
  return `${DATASET}?${params}`;
}

export function summarizeShopAndGo(json: unknown, point: LatLng): ShopAndGo | null {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return null;
  let spaces = 0;
  let nearest: (LatLng & { km: number }) | null = null;
  for (const record of results as Record<string, unknown>[]) {
    if (typeof record !== "object" || record === null) continue;
    if (Number(record.ptype) !== SHOP_AND_GO_PTYPE) continue;
    const at = record.geo_point_2d as { lat?: unknown; lon?: unknown } | null;
    const lat = Number(at?.lat);
    const lng = Number(at?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    // A spot with no count still has at least one space: it is in the list.
    const capacity = Number(record.capaciteit);
    spaces += Number.isInteger(capacity) && capacity > 0 ? capacity : 1;
    const km = distanceKm(point, { lat, lng });
    if (!nearest || km < nearest.km) nearest = { lat, lng, km };
  }
  if (!nearest) return null;
  return {
    spaces,
    nearest: {
      lat: nearest.lat,
      lng: nearest.lng,
      metres: Math.round((nearest.km * 1000) / 10) * 10,
    },
  };
}
