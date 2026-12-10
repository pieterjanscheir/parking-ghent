import { describe, expect, it } from "vitest";
import { SHOP_AND_GO_RADIUS_M, shopAndGoUrl, summarizeShopAndGo } from "./shop-and-go";

const VELDSTRAAT = { lat: 51.0527, lng: 3.7215 };

const spot = (lat: number, lon: number, capaciteit: unknown = 1, ptype: unknown = 815) => ({
  ptype,
  capaciteit,
  geo_point_2d: { lat, lon },
});

describe("shopAndGoUrl", () => {
  it("asks for the Shop & Go spots within the radius of the point", () => {
    const url = new URL(shopAndGoUrl(VELDSTRAAT));
    expect(url.hostname).toBe("gent.opendatasoft.com");
    expect(url.searchParams.get("where")).toBe(
      `within_distance(geo_point_2d, geom'POINT(3.72150 51.05270)', ${SHOP_AND_GO_RADIUS_M}m)` +
        " and ptype = 815",
    );
  });
});

describe("summarizeShopAndGo", () => {
  it("adds up the spaces and finds the nearest spot", () => {
    const result = summarizeShopAndGo(
      { results: [spot(51.0545, 3.7211, 3), spot(51.0528, 3.7216, "2"), spot(51.051, 3.72, 0)] },
      VELDSTRAAT,
    );
    expect(result?.spaces).toBe(6);
    expect(result?.nearest).toMatchObject({ lat: 51.0528, lng: 3.7216 });
    expect(result?.nearest.metres).toBe(10);
  });

  it("leaves out delivery-only bays and spots it can't place", () => {
    const result = summarizeShopAndGo(
      {
        results: [
          spot(51.0528, 3.7216, 0, 814),
          spot(51.054, 3.7215, 2),
          { ptype: 815, capaciteit: 2, geo_point_2d: null },
          null,
        ],
      },
      VELDSTRAAT,
    );
    expect(result?.spaces).toBe(2);
    expect(result?.nearest).toMatchObject({ lat: 51.054, lng: 3.7215 });
  });

  it("is null when there are none nearby or the answer is broken", () => {
    expect(summarizeShopAndGo({ results: [] }, VELDSTRAAT)).toBeNull();
    expect(summarizeShopAndGo(null, VELDSTRAAT)).toBeNull();
    expect(summarizeShopAndGo({ error_code: "ODSQLError" }, VELDSTRAAT)).toBeNull();
  });
});
