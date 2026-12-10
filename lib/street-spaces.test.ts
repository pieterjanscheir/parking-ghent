import { describe, expect, it } from "vitest";
import { STREET_SPACES_RADIUS_M, streetSpacesUrl, summarizeStreetSpaces } from "./street-spaces";

const VELDSTRAAT = { lat: 51.0527, lng: 3.7215 };

describe("streetSpacesUrl", () => {
  it("asks the portal to add up the visitors' spaces within the radius", () => {
    const url = new URL(streetSpacesUrl(VELDSTRAAT));
    expect(url.hostname).toBe("gent.opendatasoft.com");
    expect(url.searchParams.get("group_by")).toBe("pregime");
    expect(url.searchParams.get("where")).toBe(
      `within_distance(geo_point_2d, geom'POINT(3.72150 51.05270)', ${STREET_SPACES_RADIUS_M}m)` +
        " and pregime in ('0','1','2','3','4','5')",
    );
  });
});

describe("summarizeStreetSpaces", () => {
  it("adds up paid, free and blue-zone spaces and keeps the free and disc ones apart", () => {
    const json = {
      results: [
        { pregime: "2", spaces: 226 },
        { pregime: "3", spaces: 176 },
        { pregime: "5", spaces: 40 },
        { pregime: "0", spaces: 96 },
      ],
    };
    expect(summarizeStreetSpaces(json)).toEqual({ total: 538, free: 40, disc: 96 });
  });

  it("leaves out regimes that aren't for visitors and rows it can't read", () => {
    const json = {
      results: [
        { pregime: "1", spaces: 20 },
        { pregime: "6", spaces: 90 },
        { pregime: "8", spaces: 15 },
        { pregime: "4", spaces: "n/a" },
        null,
      ],
    };
    expect(summarizeStreetSpaces(json)).toEqual({ total: 20, free: 0, disc: 0 });
  });

  it("answers zero for a place without street parking, null for a broken answer", () => {
    expect(summarizeStreetSpaces({ results: [] })).toEqual({ total: 0, free: 0, disc: 0 });
    expect(summarizeStreetSpaces(null)).toBeNull();
    expect(summarizeStreetSpaces({ error_code: "ODSQLError" })).toBeNull();
  });
});
