import { distanceKm, type LatLng } from "./geo";

// Street parking spaces reserved for people with a disability card, near a
// destination. The city publishes where they are and how many spaces each
// spot has, not whether they are taken, so this is "where to look", not
// "where there is room".
//
// Asked by the visitor's browser straight from the city's open data portal,
// like the pay machines — see lib/shared-bikes.ts for why.
const DATASET =
  "https://gent.opendatasoft.com/api/explore/v2.1/catalog/datasets/parkeerplaatsen-voor-personen-met-een-handicap-gent/records";

export const ACCESSIBLE_RADIUS_M = 300;

export type AccessibleParking = {
  // Spaces within the radius, summed over all spots.
  spaces: number;
  // The nearest spot: where it is and how far, rounded to 10 m.
  nearest: LatLng & { metres: number };
};

export function accessibleParkingUrl(point: LatLng): string {
  const where = `within_distance(geo_point_2d, geom'POINT(${point.lng.toFixed(5)} ${point.lat.toFixed(5)})', ${ACCESSIBLE_RADIUS_M}m)`;
  const params = new URLSearchParams({
    limit: "100",
    select: "capaciteit,geo_point_2d",
    where,
  });
  return `${DATASET}?${params}`;
}

export function summarizeAccessibleParking(
  json: unknown,
  point: LatLng,
): AccessibleParking | null {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return null;
  let spaces = 0;
  let nearest: (LatLng & { km: number }) | null = null;
  for (const record of results as Record<string, unknown>[]) {
    if (typeof record !== "object" || record === null) continue;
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
