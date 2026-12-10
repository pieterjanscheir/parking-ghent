import { ghentHour } from "./history-profile";

// When the visitor plans to arrive: an hour on a calendar day in Ghent
// ("2026-12-11", 10). A date rather than "tomorrow", so the plan stays put
// when midnight passes: tomorrow simply becomes today.
export type Arrival = { date: string; hour: number };

export const DAYS_AHEAD = 6;
export const FIRST_HOUR = 7;
export const LAST_HOUR = 22;

const DAY_MS = 24 * 60 * 60_000;

// Calendar-day arithmetic on the date itself, not on timestamps: a day across
// a daylight-saving change isn't 24 hours long.
const utcMidnight = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const addDays = (date: string, days: number) =>
  new Date(utcMidnight(date) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) =>
  Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS);
// Monday 0 … Sunday 6, as in the weekly pattern.
export const weekdayOf = (date: string) => (new Date(utcMidnight(date)).getUTCDay() + 6) % 7;
// Noon UTC on that date, for formatting its weekday name with timeZone "UTC".
export const noonOf = (date: string) => utcMidnight(date) + DAY_MS / 2;

// The hours one can still plan for on that day: none for a day in the past or
// too far ahead, and only the hours still to come today.
export function hoursOn(now: number, date: string): number[] {
  const today = ghentHour(now);
  const offset = daysBetween(today.date, date);
  if (offset < 0 || offset > DAYS_AHEAD) return [];
  const first = offset === 0 ? Math.max(FIRST_HOUR, today.hour + 1) : FIRST_HOUR;
  const hours: number[] = [];
  for (let hour = first; hour <= LAST_HOUR; hour++) hours.push(hour);
  return hours;
}

// Today (while there is an hour left to plan for) and the next days.
export function arrivalDays(now: number): string[] {
  const today = ghentHour(now).date;
  return Array.from({ length: DAYS_AHEAD + 1 }, (_, offset) => addDays(today, offset)).filter(
    (date) => hoursOn(now, date).length > 0,
  );
}

// Whether a chosen arrival is still ahead. Once its hour has come, "now" (the
// live counts) is the better answer.
export const isAhead = (now: number, arrival: Arrival) =>
  hoursOn(now, arrival.date).includes(arrival.hour);
