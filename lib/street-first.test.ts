import { describe, expect, it } from "vitest";
import { streetFirst } from "./street-first";

const spaces = (total: number, free = 0, disc = 0) => ({ total, free, disc });

describe("streetFirst", () => {
  it("prefers free street parking, even with a garage next door", () => {
    expect(streetFirst({ spaces: spaces(83, 83), garageKm: 0.2, carFree: false })).toBe("free");
  });

  it("counts blue-zone spaces (free with a disc) as free", () => {
    expect(streetFirst({ spaces: spaces(20, 0, 5), garageKm: 0.3, carFree: false })).toBe("free");
  });

  it("prefers paid street parking over a garage that is a long walk away", () => {
    expect(streetFirst({ spaces: spaces(40), garageKm: 2, carFree: false })).toBe("far");
  });

  it("keeps a nearby garage ahead of paid street parking", () => {
    expect(streetFirst({ spaces: spaces(40), garageKm: 0.4, carFree: false })).toBeNull();
  });

  it("points to the street when no garage has room", () => {
    expect(streetFirst({ spaces: spaces(40), garageKm: null, carFree: false })).toBe("noGarage");
  });

  it("never in the car-free area, without street spaces, or while unknown", () => {
    expect(streetFirst({ spaces: spaces(83, 83), garageKm: 2, carFree: true })).toBeNull();
    expect(streetFirst({ spaces: spaces(0), garageKm: 2, carFree: false })).toBeNull();
    expect(streetFirst({ spaces: null, garageKm: 2, carFree: false })).toBeNull();
    // Car-free status unknown (still loading, or the check failed).
    expect(streetFirst({ spaces: spaces(83, 83), garageKm: 2, carFree: null })).toBeNull();
  });
});
