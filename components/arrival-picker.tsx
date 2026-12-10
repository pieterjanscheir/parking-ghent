"use client";

import { useLocale, useTranslations } from "next-intl";
import { ghentHour } from "@/lib/history-profile";

// When the visitor plans to arrive: now (the live counts), or an hour later
// today or on one of the next days (the weekly pattern).
export type Arrival = { dayOffset: number; hour: number };

const DAY_MS = 24 * 60 * 60_000;
const DAYS_AHEAD = 6;
export const FIRST_HOUR = 7;
export const LAST_HOUR = 22;

const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

// Where an arrival falls in the week, by the clocks in Ghent.
export function arrivalWeekday(now: number, arrival: Arrival): number {
  return ghentHour(now + arrival.dayOffset * DAY_MS).weekday;
}

function hoursFor(now: number, dayOffset: number): number[] {
  const first = dayOffset === 0 ? Math.max(FIRST_HOUR, ghentHour(now).hour + 1) : FIRST_HOUR;
  const hours: number[] = [];
  for (let hour = first; hour <= LAST_HOUR; hour++) hours.push(hour);
  return hours;
}

export function ArrivalPicker({
  now,
  value,
  onChange,
}: {
  now: number;
  value: Arrival | null;
  onChange: (value: Arrival | null) => void;
}) {
  const t = useTranslations("advice");
  const locale = useLocale();
  const weekdayName = (offset: number) =>
    new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "Europe/Brussels" }).format(
      now + offset * DAY_MS,
    );
  const dayLabel = (offset: number) =>
    offset === 0 ? t("arrival.today") : offset === 1 ? t("arrival.tomorrow") : weekdayName(offset);
  // Today only while there is an hour left to plan for.
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, offset) => offset).filter(
    (offset) => hoursFor(now, offset).length > 0,
  );

  const pickDay = (raw: string) => {
    if (raw === "now") return onChange(null);
    const dayOffset = Number(raw);
    const hours = hoursFor(now, dayOffset);
    const keep = value && hours.includes(value.hour) ? value.hour : null;
    onChange({ dayOffset, hour: keep ?? (dayOffset === 0 ? hours[0] : 10) });
  };

  const select =
    "rounded-md border border-primary/30 bg-background px-1.5 py-0.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <label htmlFor="arrival-day">{t("arrival.label")}</label>
      <select
        id="arrival-day"
        className={select}
        value={value ? String(value.dayOffset) : "now"}
        onChange={(event) => pickDay(event.target.value)}
      >
        <option value="now">{t("arrival.now")}</option>
        {days.map((offset) => (
          <option key={offset} value={offset}>
            {dayLabel(offset)}
          </option>
        ))}
      </select>
      {value ? (
        <select
          aria-label={t("arrival.hour")}
          className={select}
          value={value.hour}
          onChange={(event) => onChange({ ...value, hour: Number(event.target.value) })}
        >
          {hoursFor(now, value.dayOffset).map((hour) => (
            <option key={hour} value={hour}>
              {clock(hour)}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}
