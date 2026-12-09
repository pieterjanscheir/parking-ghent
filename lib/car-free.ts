import { z } from "zod";
import type { LatLng } from "./geo";
import { GeometrySchema, inPolygon, type Polygon } from "./street-zones";
import { cached } from "./ttl-cache";
import { fetchUpstream } from "./upstream";

// The car-free areas of the circulation plan: the historic centre's
// pedestrian streets and car-free squares. A destination inside one can't be
// reached by car, so the advice is to park in a garage and walk.
//
// The dataset also holds the circulation plan's sectors (Sector Rabot, …),
// which you *can* drive into; only records with a car-free area code (AV10,
// AV20, …) count.
const ENDPOINT =
  "https://gent.opendatasoft.com/api/explore/v2.1/catalog/datasets/sectoren-circulatieplan-gent/records?limit=100";

const TTL_MS = 24 * 60 * 60_000;
const RETRY_AFTER_MS = 60_000;

const RecordSchema = z.object({
  autovrijgebied_codedvalue: z.string().nullish(),
  geometry: z.object({ geometry: GeometrySchema }),
});
const ResponseSchema = z.object({ results: z.array(z.unknown()) });

export function parseCarFreeAreas(json: unknown): Polygon[] {
  const polygons: Polygon[] = [];
  for (const raw of ResponseSchema.parse(json).results) {
    const parsed = RecordSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (!/^AV\d+$/.test(parsed.data.autovrijgebied_codedvalue ?? "")) continue;
    const geometry = parsed.data.geometry.geometry;
    const shapes = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    for (const shape of shapes) {
      polygons.push(shape.map((ring) => ring.map(([lng, lat]): [number, number] => [lng, lat])));
    }
  }
  return polygons;
}

export function fetchCarFreeAreas(): Promise<Polygon[]> {
  return cached(
    "car-free-areas",
    { ttlMs: TTL_MS, errorTtlMs: RETRY_AFTER_MS, staleIfError: true },
    async () => {
      const res = await fetchUpstream(ENDPOINT);
      if (!res.ok) throw new Error(`Car-free areas failed: ${res.status} ${res.statusText}`);
      return parseCarFreeAreas(JSON.parse(res.text));
    },
  );
}

export function isCarFree(areas: Polygon[], point: LatLng): boolean {
  return areas.some((polygon) => inPolygon(point, polygon));
}
