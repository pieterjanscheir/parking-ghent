import { z } from "zod";
import type { LatLng } from "./geo";
import { GeometrySchema, inPolygon, type Polygon } from "./street-zones";
import { cached } from "./ttl-cache";
import { fetchUpstream } from "./upstream";

// The city's resident zones. A Ghent resident with a residents' permit may
// park on the street only in the zone they live in, so "resident zone 6"
// tells a permit holder whether their permit counts at this spot.
const ENDPOINT =
  "https://gent.opendatasoft.com/api/explore/v2.1/catalog/datasets/bewonerszones-gent/records?limit=100";

const TTL_MS = 24 * 60 * 60_000;
const RETRY_AFTER_MS = 60_000;

export type ResidentZone = { number: number; polygons: Polygon[] };

const RecordSchema = z.object({
  zonenr: z.number().int().positive(),
  geometry: z.object({ geometry: GeometrySchema }),
});
const ResponseSchema = z.object({ results: z.array(z.unknown()) });

export function parseResidentZones(json: unknown): ResidentZone[] {
  const zones: ResidentZone[] = [];
  for (const raw of ResponseSchema.parse(json).results) {
    const parsed = RecordSchema.safeParse(raw);
    if (!parsed.success) continue;
    const geometry = parsed.data.geometry.geometry;
    const shapes = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    zones.push({
      number: parsed.data.zonenr,
      polygons: shapes.map((shape) =>
        shape.map((ring) => ring.map(([lng, lat]): [number, number] => [lng, lat])),
      ),
    });
  }
  return zones;
}

export function fetchResidentZones(): Promise<ResidentZone[]> {
  return cached(
    "resident-zones",
    { ttlMs: TTL_MS, errorTtlMs: RETRY_AFTER_MS, staleIfError: true },
    async () => {
      const res = await fetchUpstream(ENDPOINT);
      if (!res.ok) throw new Error(`Resident zones failed: ${res.status} ${res.statusText}`);
      return parseResidentZones(JSON.parse(res.text));
    },
  );
}

// The number of the resident zone a spot is in, or null outside them all.
export function residentZoneAt(zones: ResidentZone[], point: LatLng): number | null {
  return zones.find((zone) => zone.polygons.some((p) => inPolygon(point, p)))?.number ?? null;
}
