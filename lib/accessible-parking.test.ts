import { describe, expect, it } from "vitest";
import {
  ACCESSIBLE_RADIUS_M,
  accessibleParkingUrl,
  summarizeAccessibleParking,
} from "./accessible-parking";

const VELDSTRAAT = { lat: 51.0527, lng: 3.7215 };

const spot = (lat: number, lon: number, capaciteit: unknown = 1) => ({
  capaciteit,
  geo_point_2d: { lat, lon },
});

describe("accessibleParkingUrl", () => {
  it("asks for the spots within the radius of the point", () => {
    const url = new URL(accessibleParkingUrl(VELDSTRAAT));
    expect(url.hostname).toBe("gent.opendatasoft.com");
    expect(url.searchParams.get("where")).toBe(
      `within_distance(geo_point_2d, geom'POINT(3.72150 51.05270)', ${ACCESSIBLE_RADIUS_M}m)`,
    );
  });
});

describe("summarizeAccessibleParking", () => {
  it("adds up the spaces and finds the nearest spot", () => {
    const result = summarizeAccessibleParking(
      { results: [spot(51.0545, 3.7211, 3), spot(51.0528, 3.7216, "2"), spot(51.051, 3.72)] },
      VELDSTRAAT,
    );
    expect(result?.spaces).toBe(6);
    expect(result?.nearest).toMatchObject({ lat: 51.0528, lng: 3.7216 });
    expect(result?.nearest.metres).toBe(10);
  });

  it("counts a spot without a usable count as one space", () => {
    const result = summarizeAccessibleParking(
      { results: [spot(51.0528, 3.7216, null), spot(51.0529, 3.7216, -4)] },
      VELDSTRAAT,
    );
    expect(result?.spaces).toBe(2);
  });

  it("is null when there is nothing usable nearby", () => {
    expect(summarizeAccessibleParking({ results: [] }, VELDSTRAAT)).toBeNull();
    expect(summarizeAccessibleParking({ results: [{ capaciteit: 1 }] }, VELDSTRAAT)).toBeNull();
    expect(summarizeAccessibleParking(null, VELDSTRAAT)).toBeNull();
  });
});
