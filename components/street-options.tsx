"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { LatLng } from "@/lib/geo";
import { AccessibleParkingNote } from "./accessible-parking-note";
import { ShopAndGoNote } from "./shop-and-go-note";
import { StreetSpacesNote } from "./street-spaces-note";

// The street-parking extras for a destination: how many street spaces a
// visitor may use, disabled parking and Shop & Go spots. Folded away under
// one line so the best-choice card stays short; the garage advice comes
// first, these are for whoever wants to look.
export function StreetOptions({ at }: { at: LatLng }) {
  const t = useTranslations("street");
  return (
    <details className="group mt-2 border-t border-primary/15 pt-2 text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-3.5 shrink-0 transition-transform group-open:rotate-90"
          aria-hidden
        />
        {t("more")}
      </summary>
      <div className="mt-1.5 space-y-1.5 pl-[1.125rem]">
        <StreetSpacesNote at={at} className="" />
        <AccessibleParkingNote at={at} className="" />
        <ShopAndGoNote at={at} className="" />
      </div>
    </details>
  );
}
