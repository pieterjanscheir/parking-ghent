"use client";

import { CalendarDays, TrendingDown, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { headlineEvent } from "@/lib/city-calendar";

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

// Busy-day context above the advice: "Christmas market today: garages near
// the centre fill up earlier than usual." from lib/city-calendar.ts, and,
// for now, how today compares with comparable days ("Garages are 20% busier
// than usual for this time"), the figure lib/chance.ts adjusts by.
export function CityDayNote({
  date,
  today,
  busyRatio = null,
}: {
  // The Ghent date the advice is for.
  date: string;
  today: boolean;
  busyRatio?: number | null;
}) {
  const t = useTranslations("advice.cityDay");
  const tKinds = useTranslations("advice.chance.kinds");
  const event = headlineEvent(date);
  const shown = event && event.impact !== "low" ? event : null;
  const when = today ? "today" : "other";
  const busyPercent = busyRatio === null ? 0 : Math.round((busyRatio - 1) * 100);
  const showBusy = today && Math.abs(busyPercent) >= 10;
  if (!shown && !showBusy) return null;
  return (
    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
      {shown ? (
        <p className="flex items-start gap-1.5">
          <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          <span>
            {shown.kind === "publicHoliday"
              ? t(`holiday.${when}`)
              : capitalize(t(`busier.${when}`, { event: tKinds(shown.kind) }))}
          </span>
        </p>
      ) : null}
      {showBusy ? (
        <p className="flex items-start gap-1.5">
          {busyPercent > 0 ? (
            <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          ) : (
            <TrendingDown className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          )}
          <span>
            {busyPercent > 0
              ? t("busyNow", { percent: busyPercent })
              : t("quietNow", { percent: -busyPercent })}
          </span>
        </p>
      ) : null}
    </div>
  );
}
