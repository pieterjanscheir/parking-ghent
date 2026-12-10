"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { LatLng } from "@/lib/geo";
import type { Parking } from "@/lib/parkings.schema";
import { hasPatternAt, suggestGarageAt } from "@/lib/plan-ahead";
import { useTypicalProfile } from "@/lib/use-typical-profile";
import { useFormatDistance } from "./use-labels";

const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

// The best choice for a later arrival, from this site's own weekly pattern
// rather than the live counts: "Sint-Michiels · usually about 120 free around
// 14:00", the reason the nearest garage isn't it, and a plan B.
export function PlannedAdvice({
  parkings,
  origin,
  walking,
  weekday,
  hour,
}: {
  parkings: Parking[];
  origin: LatLng;
  walking: boolean;
  weekday: number;
  hour: number;
}) {
  const t = useTranslations("advice");
  const formatDistance = useFormatDistance();
  const profile = useTypicalProfile();
  if (profile === undefined) return null;
  const time = clock(hour);
  const plan = profile ? suggestGarageAt(parkings, origin, profile, weekday, hour) : null;
  if (!plan) {
    return (
      <p className="mt-2 text-sm text-muted-foreground">
        {hasPatternAt(parkings, profile, weekday, hour)
          ? t("planned.none", { time })
          : t("planned.noPattern")}
      </p>
    );
  }
  const passed = plan.passedOver;
  return (
    <>
      <div className="mt-2 min-w-0">
        <Link
          href={`/parkings/${encodeURIComponent(plan.best.parking.id)}`}
          className="font-heading text-xl font-bold tracking-tight underline-offset-4 hover:underline"
        >
          {plan.best.parking.name}
        </Link>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {formatDistance(plan.best.km, walking)} ·{" "}
          <span className="text-foreground">{t("planned.free", { count: plan.best.free, time })}</span>
        </p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {passed
          ? t(`planned.passed.${passed.reason}`, { name: passed.parking.name, time })
          : t("nearestToo")}
      </p>
      {plan.runnerUp ? (
        <p className="mt-2 border-t border-primary/15 pt-2 text-xs text-muted-foreground">
          {t("runnerUp")}{" "}
          <Link
            href={`/parkings/${encodeURIComponent(plan.runnerUp.parking.id)}`}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {plan.runnerUp.parking.name}
          </Link>{" "}
          · {formatDistance(plan.runnerUp.km, walking)} ·{" "}
          <span className="text-foreground">
            {t("planned.free", { count: plan.runnerUp.free, time })}
          </span>
        </p>
      ) : null}
      <p className="mt-2 text-[11px] text-muted-foreground/80">{t("planned.source")}</p>
    </>
  );
}
