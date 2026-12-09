import { describe, expect, it } from "vitest";
import { isCarFree, parseCarFreeAreas } from "./car-free";

function square(lng: number, lat: number, half: number): [number, number][] {
  return [
    [lng - half, lat - half],
    [lng + half, lat - half],
    [lng + half, lat + half],
    [lng - half, lat + half],
    [lng - half, lat - half],
  ];
}

function record(code: string | null, coordinates: unknown, type = "Polygon") {
  return {
    naam: "Kuip_VGG_Centrum",
    zone: "Voetgangersstraat",
    autovrijgebied_codedvalue: code,
    geometry: { type: "Feature", geometry: { type, coordinates }, properties: {} },
  };
}

const parse = (...records: unknown[]) =>
  parseCarFreeAreas({ total_count: records.length, results: records });

const KORENMARKT = { lat: 51.0545, lng: 3.7211 };
const DAMPOORT = { lat: 51.0558, lng: 3.7408 };

describe("parseCarFreeAreas", () => {
  it("keeps the car-free areas and skips the circulation sectors", () => {
    const areas = parse(
      record("AV10", [square(3.7211, 51.0545, 0.002)]),
      record(null, [square(3.7408, 51.0558, 0.002)]),
      record("Getw", [square(3.7408, 51.0558, 0.002)]),
    );
    expect(areas).toHaveLength(1);
    expect(isCarFree(areas, KORENMARKT)).toBe(true);
    expect(isCarFree(areas, DAMPOORT)).toBe(false);
  });

  it("reads multipolygons and skips records it can't read", () => {
    const areas = parse(
      record("AV20", [[square(3.7211, 51.0545, 0.001)], [square(3.7408, 51.0558, 0.001)]], "MultiPolygon"),
      { autovrijgebied_codedvalue: "AV10", geometry: null },
    );
    expect(areas).toHaveLength(2);
    expect(isCarFree(areas, DAMPOORT)).toBe(true);
  });
});

describe("isCarFree", () => {
  it("is false with no areas, so missing data never warns", () => {
    expect(isCarFree([], KORENMARKT)).toBe(false);
  });
});
