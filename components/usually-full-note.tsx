"use client";

import { Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ghentHour, usuallyFullBy } from "@/lib/history-profile";
import { COMFORTABLE_SPACES } from "@/lib/recommend";
import { useTypicalProfile } from "@/lib/use-typical-profile";

// 4 January 2027 is a Monday: a fixed week to take the weekday names from.
const A_MONDAY = Date.UTC(2027, 0, 4, 12);
const DAY_MS = 24 * 60 * 60_000;

// "Usually full by 11:00 on a typical Saturday: go soon, or keep plan B in
// mind." Under the best choice, when the garage has room now but this site's
// own measurements say it usually runs out of it within a few hours. Shows
// nothing without a pattern for this garage. `now` is the clock the live
// advice uses (corrected by the server's time), so both read the same hour.
export function UsuallyFullNote({ garageId, now }: { garageId: string; now: number }) {
  const t = useTranslations("advice");
  const locale = useLocale();
  const profile = useTypicalProfile();
  if (!profile || now === 0) return null;
  const full = usuallyFullBy(profile, garageId, now, { below: COMFORTABLE_SPACES });
  if (!full) return null;
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(
    A_MONDAY + ghentHour(now).weekday * DAY_MS,
  );
  return (
    <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
      <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        {t("usuallyFull", { time: `${String(full.hour).padStart(2, "0")}:00`, weekday })}
      </span>
    </p>
  );
}
