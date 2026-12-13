import { describe, expect, it } from "vitest";
import { addDays } from "./arrival";
import {
  behavesLike,
  CITY_EVENTS,
  dayKindKey,
  eventsOn,
  headlineEvent,
  pickHeadline,
  type CityEvent,
} from "./city-calendar";

const ids = (date: string) => eventsOn(date).map((event) => event.id);

describe("city calendar", () => {
  it("finds every event on a Christmas-market Sunday", () => {
    // Sunday 13 December 2026: market and an extra shopping Sunday, before
    // the school holidays start.
    expect(ids("2026-12-13").sort()).toEqual(["shopping-sunday-2026-12-13", "winter-in-gent-2026"]);
    // Both ends of a range count.
    expect(ids("2026-12-03")).toContain("winter-in-gent-2026");
    expect(ids("2027-01-03")).toContain("winter-in-gent-2026");
    expect(ids("2027-01-04")).not.toContain("winter-in-gent-2026");
  });

  it("treats a public holiday like a Sunday", () => {
    expect(behavesLike("2026-12-25")).toBe(6); // Christmas, a Friday
    expect(behavesLike("2027-05-01")).toBe(6); // Labour Day, a Saturday
    expect(behavesLike("2027-02-16")).toBe(1); // an ordinary Tuesday
    expect(behavesLike("2026-12-26")).toBe(5); // the day after Christmas is no holiday
  });

  it("keys a day by the kinds that change the numbers", () => {
    expect(dayKindKey("2026-12-13")).toBe("christmasMarket+shoppingSunday");
    // Sorted and de-duplicated; the school holiday is dropped beside them.
    expect(dayKindKey("2027-01-03")).toBe("christmasMarket+sales+shoppingSunday");
    expect(dayKindKey("2027-07-21")).toBe("gentseFeesten+publicHoliday");
    // A school holiday on its own still marks the day.
    expect(dayKindKey("2027-02-10")).toBe("schoolHoliday");
    expect(dayKindKey("2027-02-16")).toBe("");
  });

  it("picks the most notable event for the headline", () => {
    expect(headlineEvent("2026-12-25")?.id).toBe("winter-in-gent-2026"); // over Christmas Day
    expect(headlineEvent("2027-07-21")?.id).toBe("gentse-feesten-2027"); // over the national day
    expect(headlineEvent("2027-07-04")?.kind).toBe("shoppingSunday"); // high over the medium sales
    expect(headlineEvent("2027-05-01")?.kind).toBe("publicHoliday");
    expect(headlineEvent("2027-02-10")?.kind).toBe("schoolHoliday");
    expect(headlineEvent("2027-02-16")).toBeNull();

    // Same impact: the kind order decides, whatever order they come in.
    const event = (kind: CityEvent["kind"]): CityEvent => ({
      id: kind,
      kind,
      from: "2027-01-01",
      to: "2027-01-01",
      impact: "high",
      source: "",
    });
    const kinds = ["shoppingSunday", "lightFestival", "gentseFeesten", "christmasMarket"] as const;
    expect(pickHeadline(kinds.map(event))?.kind).toBe("christmasMarket");
    expect(pickHeadline(kinds.slice(0, 3).map(event))?.kind).toBe("gentseFeesten");
    expect(pickHeadline([])).toBeNull();
  });

  it("holds sane data", () => {
    const valid = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && addDays(date, 0) === date;
    const seen = new Set<string>();
    CITY_EVENTS.forEach((event, i) => {
      expect(valid(event.from), event.id).toBe(true);
      expect(valid(event.to), event.id).toBe(true);
      expect(event.from <= event.to, event.id).toBe(true);
      expect(event.source, event.id).toMatch(/^https:\/\//);
      if (event.hours) expect(0 <= event.hours.from && event.hours.from < event.hours.to && event.hours.to <= 24).toBe(true);
      if (i > 0) expect(CITY_EVENTS[i - 1].from <= event.from, event.id).toBe(true);
      expect(seen.has(event.id), event.id).toBe(false);
      seen.add(event.id);
    });
    // Shopping Sundays and the market's last day fall on a Sunday.
    for (const event of CITY_EVENTS) {
      if (event.kind === "shoppingSunday" || event.kind === "christmasMarket") {
        expect(new Date(`${event.to}T12:00:00Z`).getUTCDay(), event.id).toBe(0);
      }
    }
  });
});
