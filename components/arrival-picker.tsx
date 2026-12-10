"use client";

import { useLocale, useTranslations } from "next-intl";
import { ghentHour } from "@/lib/history-profile";
import { arrivalDays, daysBetween, hoursOn, noonOf, type Arrival } from "@/lib/arrival";

const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

// "Arriving: now / today / tomorrow / Saturday … at 10:00". Now means the
// live counts; a later hour asks the weekly pattern.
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
  const today = ghentHour(now).date;
  const dayLabel = (date: string) => {
    const offset = daysBetween(today, date);
    if (offset === 0) return t("arrival.today");
    if (offset === 1) return t("arrival.tomorrow");
    return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(noonOf(date));
  };

  const pickDay = (raw: string) => {
    if (raw === "now") return onChange(null);
    const hours = hoursOn(now, raw);
    const keep = value && hours.includes(value.hour) ? value.hour : null;
    onChange({ date: raw, hour: keep ?? (raw === today ? hours[0] : 10) });
  };

  const select =
    "rounded-md border border-primary/30 bg-background px-1.5 py-0.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <label htmlFor="arrival-day">{t("arrival.label")}</label>
      <select
        id="arrival-day"
        className={select}
        value={value ? value.date : "now"}
        onChange={(event) => pickDay(event.target.value)}
      >
        <option value="now">{t("arrival.now")}</option>
        {arrivalDays(now).map((date) => (
          <option key={date} value={date}>
            {dayLabel(date)}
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
          {hoursOn(now, value.date).map((hour) => (
            <option key={hour} value={hour}>
              {clock(hour)}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}
