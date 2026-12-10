import { z } from "zod";
import type { RouteLine } from "./approach-routes";
import { cached } from "./ttl-cache";
import { fetchUpstream } from "./upstream";
import { wallClockToEpoch } from "./zoned-time";

// Streets closed to cars because of road works, from the city's register of
// diversions and interruptions. Matched against a garage's signposted
// approach route, it answers "is the way in blocked?".
//
// The register also lists the diversion routes themselves ("Wegomlegging")
// and closures for cyclists or pedestrians only; only interruptions that
// apply to cars ("Personenvervoer") count here.
const ENDPOINT =
  "https://gent.opendatasoft.com/api/explore/v2.1/catalog/datasets/omleidingen-en-onderbrekingen/exports/json?select=vergunningid,startdatum,einddatum,type,onderbrekingstype,vervoersmodus,linestring_f";

// New permits appear during the day; half an hour is fresh enough.
const TTL_MS = 30 * 60_000;
const RETRY_AFTER_MS = 60_000;
const TIME_ZONE = "Europe/Brussels";

// The register's codes: type 2 is an interruption (1 a diversion route),
// mode 40 is cars and other passenger traffic. Whether the interruption is
// full is read from its label: the code for "Volledig" is 0 in some records
// and 1 in others, and 0 also means "Deels".
const INTERRUPTION = 2;
const CARS = 40;

export type RoadClosure = {
  // The permit it belongs to: one permit often closes several segments.
  permit: string;
  // Epoch ms.
  start: number;
  end: number;
  // False when the street is only partly closed (one direction, one lane).
  full: boolean;
  // [lat, lng] pairs, like the approach routes.
  line: RouteLine;
};

const Coded = z.object({ code: z.number(), label: z.string().nullish() });
// The register stores these as JSON text inside the record.
const jsonText = <T extends z.ZodTypeAny>(schema: T) =>
  z.string().transform((text, ctx) => {
    try {
      return schema.parse(JSON.parse(text)) as z.infer<T>;
    } catch {
      ctx.addIssue({ code: "custom", message: "not the expected JSON" });
      return z.NEVER;
    }
  });

const RecordSchema = z.object({
  vergunningid: z.union([z.string(), z.number()]).nullish(),
  startdatum: z.string(),
  einddatum: z.string(),
  type: jsonText(Coded),
  onderbrekingstype: jsonText(Coded).nullish(),
  vervoersmodus: jsonText(z.array(Coded)),
  linestring_f: z.object({
    geometry: z.object({
      type: z.literal("LineString"),
      coordinates: z.array(z.tuple([z.number(), z.number()]).rest(z.number())).min(2),
    }),
  }),
});

const round = (value: number) => Math.round(value * 1e5) / 1e5;

export function parseRoadClosures(json: unknown): RoadClosure[] {
  const closures: RoadClosure[] = [];
  for (const raw of z.array(z.unknown()).parse(json)) {
    const parsed = RecordSchema.safeParse(raw);
    if (!parsed.success) continue;
    const r = parsed.data;
    if (r.type.code !== INTERRUPTION) continue;
    if (!r.vervoersmodus.some((mode) => mode.code === CARS)) continue;
    const start = wallClockToEpoch(r.startdatum, TIME_ZONE);
    const end = wallClockToEpoch(r.einddatum, TIME_ZONE);
    if (start === null || end === null) continue;
    closures.push({
      permit: String(r.vergunningid ?? `${r.startdatum}/${r.einddatum}`),
      start,
      end,
      full: r.onderbrekingstype?.label === "Volledig",
      line: r.linestring_f.geometry.coordinates.map(
        ([lng, lat]): [number, number] => [round(lat), round(lng)],
      ),
    });
  }
  return closures;
}

export function fetchRoadClosures(): Promise<RoadClosure[]> {
  return cached(
    "road-closures",
    { ttlMs: TTL_MS, errorTtlMs: RETRY_AFTER_MS, staleIfError: true },
    async () => {
      const res = await fetchUpstream(ENDPOINT);
      if (!res.ok) throw new Error(`Road closures failed: ${res.status} ${res.statusText}`);
      return parseRoadClosures(JSON.parse(res.text));
    },
  );
}

// Metres per degree around Ghent: good enough for "within a few metres".
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LNG = 111_320 * Math.cos((51.05 * Math.PI) / 180);

function pointToSegmentMetres(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): number {
  const px = (p[1] - a[1]) * M_PER_DEG_LNG;
  const py = (p[0] - a[0]) * M_PER_DEG_LAT;
  const bx = (b[1] - a[1]) * M_PER_DEG_LNG;
  const by = (b[0] - a[0]) * M_PER_DEG_LAT;
  const lengthSq = bx * bx + by * by;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / lengthSq));
  return Math.hypot(px - t * bx, py - t * by);
}

function nearRoute(point: [number, number], route: RouteLine, metres: number): boolean {
  for (let i = 1; i < route.length; i++) {
    if (pointToSegmentMetres(point, route[i - 1], route[i]) <= metres) return true;
  }
  return false;
}

function segmentMetres(a: [number, number], b: [number, number]): number {
  return Math.hypot((b[1] - a[1]) * M_PER_DEG_LNG, (b[0] - a[0]) * M_PER_DEG_LAT);
}

// How many metres of a closure run along a set of routes. Both are drawn
// along street centre lines, by different people, so they rarely share exact
// points: a stretch counts when it stays within `metres` of a route. Walking
// the closure in steps of a few metres keeps a side street that only meets
// the route at a junction from counting as "on" it.
const STEP_M = 5;

function metresAlong(closure: RouteLine, routes: RouteLine[], metres: number): number {
  let along = 0;
  for (let i = 1; i < closure.length; i++) {
    const a = closure[i - 1];
    const b = closure[i];
    const length = segmentMetres(a, b);
    const steps = Math.max(1, Math.ceil(length / STEP_M));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const point: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (routes.some((route) => nearRoute(point, route, metres))) along += length / steps;
    }
  }
  return along;
}

export type ClosureSummary = {
  // Separate permits, not segments.
  count: number;
  // Whether any of them closes the street completely.
  anyFull: boolean;
  // When the last of them ends, epoch ms.
  until: number;
  lines: RouteLine[];
};

// The closures in force now that lie on any of a garage's approach routes,
// or null when there are none.
export function closuresOnRoutes(
  closures: RoadClosure[],
  routes: RouteLine[],
  now: number,
  { metres = 12, minAlong = 30 }: { metres?: number; minAlong?: number } = {},
): ClosureSummary | null {
  if (routes.length === 0) return null;
  const hits = closures
    .filter((c) => c.start <= now && now <= c.end)
    .filter((c) => metresAlong(c.line, routes, metres) >= minAlong);
  if (hits.length === 0) return null;
  return {
    count: new Set(hits.map((c) => c.permit)).size,
    anyFull: hits.some((c) => c.full),
    until: Math.max(...hits.map((c) => c.end)),
    lines: hits.map((c) => c.line),
  };
}
