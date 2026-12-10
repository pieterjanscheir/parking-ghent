"use client";

import { useMemo } from "react";
import { ExternalLink, Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import type { LatLng } from "@/lib/geo";
import {
  SHOP_AND_GO_MINUTES,
  SHOP_AND_GO_RADIUS_M,
  shopAndGoUrl,
  summarizeShopAndGo,
} from "@/lib/shop-and-go";
import { useCityData } from "@/lib/use-city-data";
import { cn } from "@/lib/utils";

// "Quick stop? Shop & Go: free for 30 minutes, 6 spaces within 300 m, nearest
// about 120 m away (parking disc, 7–19 h) · On the map". Shows nothing while
// loading, when the lookup fails, or when there are none nearby.
export function ShopAndGoNote({ at, className }: { at: LatLng; className?: string }) {
  const t = useTranslations("shopAndGo");
  const json = useCityData(shopAndGoUrl(at));
  const found = useMemo(() => (json === null ? null : summarizeShopAndGo(json, at)), [json, at]);
  if (!found) return null;
  const mapUrl = `https://www.google.com/maps/search/?${new URLSearchParams({
    api: "1",
    query: `${found.nearest.lat.toFixed(5)},${found.nearest.lng.toFixed(5)}`,
  })}`;
  return (
    <p className={cn("text-xs text-muted-foreground", className ?? "mt-2 border-t border-primary/15 pt-2")}>
      <Timer className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
      {t("summary", {
        minutes: SHOP_AND_GO_MINUTES,
        count: found.spaces,
        radius: SHOP_AND_GO_RADIUS_M,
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
