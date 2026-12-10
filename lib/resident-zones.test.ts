import { describe, expect, it } from "vitest";
import { parseResidentZones, residentZoneAt } from "./resident-zones";

function square(lng: number, lat: number, half: number): [number, number][] {
  return [
    [lng - half, lat - half],
    [lng + half, lat - half],
    [lng + half, lat + half],
    [lng - half, lat + half],
    [lng - half, lat - half],
  ];
}

function record(zonenr: unknown, coordinates: unknown, type = "Polygon") {
  return {
    zonenr,
    zone: null,
    id: `BEW${zonenr}`,
    geometry: { type: "Feature", geometry: { type, coordinates }, properties: {} },
  };
}

const parse = (...records: unknown[]) =>
  parseResidentZones({ total_count: records.length, results: records });

const KORENMARKT = { lat: 51.0545, lng: 3.7211 };
const DAMPOORT = { lat: 51.0558, lng: 3.7408 };
const FAR_AWAY = { lat: 51.1, lng: 3.6 };

describe("parseResidentZones", () => {
  it("reads each zone's number and outline", () => {
    const zones = parse(
      record(1, [square(3.7211, 51.0545, 0.002)]),
      record(6, [[square(3.7408, 51.0558, 0.002)]], "MultiPolygon"),
    );
    expect(zones.map((z) => z.number)).toEqual([1, 6]);
    expect(residentZoneAt(zones, KORENMARKT)).toBe(1);
    expect(residentZoneAt(zones, DAMPOORT)).toBe(6);
    expect(residentZoneAt(zones, FAR_AWAY)).toBeNull();
  });

  it("skips records without a zone number or outline", () => {
    const zones = parse(
      record(null, [square(3.7211, 51.0545, 0.002)]),
      { zonenr: 4, geometry: null },
    );
    expect(zones).toEqual([]);
  });
});

describe("residentZoneAt", () => {
  it("is null with no zones, so missing data shows nothing", () => {
    expect(residentZoneAt([], KORENMARKT)).toBeNull();
  });
});
