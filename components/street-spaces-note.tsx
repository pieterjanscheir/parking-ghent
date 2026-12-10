"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { LatLng } from "@/lib/geo";
import {
  STREET_SPACES_RADIUS_M,
  streetSpacesUrl,
  summarizeStreetSpaces,
} from "@/lib/street-spaces";
import { useCityData } from "@/lib/use-city-data";
import { cn } from "@/lib/utils";

// "Street parking for visitors: about 20 spaces within 300 m. No live count,
// so they may all be taken." Next to the zone note in the destination advice:
// the zone says what it costs, this says how much of it there is. Shows
// nothing while loading or when the lookup fails.
export function StreetSpacesNote({ at, className }: { at: LatLng; className?: string }) {
  const t = useTranslations("streetSpaces");
  const json = useCityData(streetSpacesUrl(at));
  const spaces = useMemo(() => (json === null ? null : summarizeStreetSpaces(json)), [json]);
  if (!spaces) return null;
  return (
    <p className={cn("text-xs text-muted-foreground", className ?? "mt-1")}>
      {spaces.total === 0 ? (
        t("none", { radius: STREET_SPACES_RADIUS_M })
      ) : (
        <>
          {t("some", { count: spaces.total, radius: STREET_SPACES_RADIUS_M })}
          {spaces.free > 0 ? <> {t("free", { count: spaces.free })}</> : null}
          {spaces.disc > 0 ? <> {t("disc", { count: spaces.disc })}</> : null}{" "}
          {t("noLiveCount")}
        </>
      )}
    </p>
  );
}
