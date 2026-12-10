"use client";

import { useMemo } from "react";
import { Accessibility, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ACCESSIBLE_RADIUS_M,
  accessibleParkingUrl,
  summarizeAccessibleParking,
} from "@/lib/accessible-parking";
import type { LatLng } from "@/lib/geo";
import { useCityData } from "@/lib/use-city-data";
import { cn } from "@/lib/utils";

// "Disabled parking: 14 spaces within 300 m, nearest 60 m away · On the map".
// Shows nothing while loading, when the lookup fails, or when there are no
// reserved spaces nearby: it is an extra, not worth an error message.
export function AccessibleParkingNote({ at, className }: { at: LatLng; className?: string }) {
  const t = useTranslations("accessible");
  const json = useCityData(accessibleParkingUrl(at));
  const found = useMemo(() => (json === null ? null : summarizeAccessibleParking(json, at)), [json, at]);
  if (!found) return null;
  const mapUrl = `https://www.google.com/maps/search/?${new URLSearchParams({
    api: "1",
    query: `${found.nearest.lat.toFixed(5)},${found.nearest.lng.toFixed(5)}`,
  })}`;
  return (
    <p className={cn("text-xs text-muted-foreground", className ?? "mt-2 border-t border-primary/15 pt-2")}>
      <Accessibility className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
      {t("summary", {
        count: found.spaces,
        radius: ACCESSIBLE_RADIUS_M,
        metres: Math.max(10, found.nearest.metres),
      })}{" "}
      ·{" "}
      <a
        href={mapUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
      >
        {t("onMap")}
        <ExternalLink className="size-3" aria-hidden />
      </a>
    </p>
  );
}
