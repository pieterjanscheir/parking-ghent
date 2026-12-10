import { describe, expect, it } from "vitest";
import { addDays, arrivalDays, daysBetween, hoursOn, isAhead, weekdayOf } from "./arrival";

// Ghent is UTC+1 in winter, UTC+2 in summer.
const at = (iso: string) => Date.parse(iso);

describe("arrival dates", () => {
  it("counts calendar days across a daylight-saving change", () => {
    // Saturday 27 March 2027, 23:30 in Ghent; clocks go forward that night.
    const now = at("2027-03-27T22:30:00Z");
    const [today, tomorrow] = arrivalDays(now);
    expect(today).toBe("2027-03-28"); // 23:30 has no hour left: today is skipped
    expect(tomorrow).toBe("2027-03-29");
    expect(addDays("2027-03-27", 1)).toBe("2027-03-28");
    expect(weekdayOf("2027-03-28")).toBe(6); // Sunday
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
  });

  it("keeps tomorrow's plan on the same day after midnight", () => {
    const arrival = { date: "2026-12-11", hour: 10 };
    expect(isAhead(at("2026-12-10T22:59:00Z"), arrival)).toBe(true); // 23:59 the day before
    expect(isAhead(at("2026-12-10T23:01:00Z"), arrival)).toBe(true); // 00:01 that day
    expect(hoursOn(at("2026-12-10T23:01:00Z"), "2026-12-11")[0]).toBe(7);
  });

  it("drops an arrival once its hour has come", () => {
    const arrival = { date: "2026-12-11", hour: 10 };
    expect(isAhead(at("2026-12-11T08:59:00Z"), arrival)).toBe(true); // 09:59
    expect(isAhead(at("2026-12-11T09:00:00Z"), arrival)).toBe(false); // 10:00
    expect(isAhead(at("2026-12-12T09:00:00Z"), arrival)).toBe(false); // a day later
  });
});
