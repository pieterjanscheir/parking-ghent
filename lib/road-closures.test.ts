import { describe, expect, it } from "vitest";
import type { RouteLine } from "./approach-routes";
import { closuresOnRoutes, parseRoadClosures, type RoadClosure } from "./road-closures";

const NOW = Date.UTC(2026, 11, 9, 17, 0, 0);
const DAY = 24 * 60 * 60_000;

// A route running east along one street, as [lat, lng].
const ROUTE: RouteLine = [
  [51.05, 3.72],
  [51.05, 3.725],
];

function record(overrides: Record<string, unknown> = {}) {
  return {
    vergunningid: "731448",
    startdatum: "2026-12-01T06:00:00",
    einddatum: "2026-12-18T22:00:00",
    type: '{"code": 2, "label": "Onderbreking", "omschrijving": null}',
    onderbrekingstype: '{"code": 1, "label": "Volledig", "omschrijving": null}',
    vervoersmodus: '[{"code": 20, "label": "Fietsers"}, {"code": 40, "label": "Personenvervoer"}]',
    linestring_f: {
      type: "Feature",
      geometry: { type: "LineString", coordinates: [[3.721, 51.05], [3.722, 51.05]] },
    },
    ...overrides,
  };
}

function closure(line: RouteLine, overrides: Partial<RoadClosure> = {}): RoadClosure {
  return { permit: "1", start: NOW - DAY, end: NOW + DAY, full: true, line, ...overrides };
}

describe("parseRoadClosures", () => {
  it("reads a closure for cars, in Brussels time, as [lat, lng]", () => {
    const [c] = parseRoadClosures([record()]);
    expect(c.permit).toBe("731448");
    expect(c.full).toBe(true);
    // 22:00 in Brussels in winter is 21:00 UTC.
    expect(new Date(c.end).toISOString()).toBe("2026-12-18T21:00:00.000Z");
    expect(c.line[0]).toEqual([51.05, 3.721]);
  });

  it("reads 'full' from the label, whatever its code", () => {
    const partly = record({ onderbrekingstype: '{"code": 0, "label": "Deels"}' });
    const fullZero = record({ onderbrekingstype: '{"code": 0, "label": "Volledig"}' });
    expect(parseRoadClosures([partly, fullZero]).map((c) => c.full)).toEqual([false, true]);
  });

  it("skips diversion routes, closures that don't apply to cars, and broken records", () => {
    const diversion = record({ type: '{"code": 1, "label": "Wegomlegging"}' });
    const bikesOnly = record({ vervoersmodus: '[{"code": 20, "label": "Fietsers"}]' });
    const noLine = record({ linestring_f: null });
    const badJson = record({ type: "not json" });
    expect(parseRoadClosures([diversion, bikesOnly, noLine, badJson])).toEqual([]);
  });
});

describe("closuresOnRoutes", () => {
  it("counts a closure that runs along the route, once per permit", () => {
    const along: RouteLine = [
      [51.05, 3.721],
      [51.05, 3.722],
    ];
    const result = closuresOnRoutes(
      [closure(along), closure(along, { end: NOW + 5 * DAY })],
      [ROUTE],
      NOW,
    );
    expect(result).toMatchObject({ count: 1, anyFull: true, until: NOW + 5 * DAY });
    expect(result?.lines).toHaveLength(2);
  });

  it("ignores a side street that only meets the route at a junction", () => {
    const crossing: RouteLine = [
      [51.05, 3.7225],
      [51.052, 3.7225],
    ];
    expect(closuresOnRoutes([closure(crossing)], [ROUTE], NOW)).toBeNull();
  });

  it("ignores closures that haven't started or are over, and garages without a route", () => {
    const along: RouteLine = [
      [51.05, 3.721],
      [51.05, 3.722],
    ];
    const later = closure(along, { start: NOW + DAY, end: NOW + 2 * DAY });
    const over = closure(along, { start: NOW - 2 * DAY, end: NOW - DAY });
    expect(closuresOnRoutes([later, over], [ROUTE], NOW)).toBeNull();
    expect(closuresOnRoutes([closure(along)], [], NOW)).toBeNull();
  });

  it("says partly when none of them closes the street completely", () => {
    const along: RouteLine = [
      [51.05, 3.721],
      [51.05, 3.722],
    ];
    expect(closuresOnRoutes([closure(along, { full: false })], [ROUTE], NOW)?.anyFull).toBe(false);
  });
});
