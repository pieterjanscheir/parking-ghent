"use client";

import { useMemo, type ComponentProps } from "react";
import type { LatLng } from "@/lib/geo";
import { streetFirst } from "@/lib/street-first";
import { streetSpacesUrl, summarizeStreetSpaces } from "@/lib/street-spaces";
import { useCityData } from "@/lib/use-city-data";
import { DestinationAdvice } from "./destination-advice";
import { useStreetZone } from "./street-zone-note";

// The best-choice card for a destination, told whether the street beats a
// garage there. Until both the street spaces and the car-free check are in,
// the card shows the garage as usual; it switches once it knows.
export function StreetFirstAdvice({
  at,
  ...props
}: Omit<ComponentProps<typeof DestinationAdvice>, "street"> & { at: LatLng }) {
  const json = useCityData(streetSpacesUrl(at));
  const spaces = useMemo(() => (json === null ? null : summarizeStreetSpaces(json)), [json]);
  const zone = useStreetZone(at);
  const reason = streetFirst({
    spaces,
    garageKm: props.suggestion?.bestKm ?? null,
    carFree: zone ? zone.carFree : null,
  });
  return <DestinationAdvice {...props} street={reason && spaces ? { reason, spaces } : null} />;
}
