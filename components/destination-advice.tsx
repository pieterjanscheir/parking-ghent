"use client";

import { useState } from "react";
import { ExternalLink, Footprints, ParkingCircle, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { walkingMinutes, type LatLng } from "@/lib/geo";
import type { Parking } from "@/lib/parkings.schema";
import { isAhead, type Arrival } from "@/lib/arrival";
import { ArrivalPicker } from "./arrival-picker";
import { ChanceLine } from "./chance-line";
import { CityDayNote } from "./city-day-note";
import { percent, type Chance } from "@/lib/chance";
import { ghentHour } from "@/lib/history-profile";
import { PlannedAdvice } from "./planned-advice";
import type { ParkAndRideHint, Suggestion } from "@/lib/recommend";
import type { StreetFirstReason } from "@/lib/street-first";
import { STREET_SPACES_RADIUS_M, type StreetSpaces } from "@/lib/street-spaces";
import { ParkingActions } from "./parking-actions";
import { cn } from "@/lib/utils";
import { useFormatDistance } from "./use-labels";
import { UsuallyFullNote } from "./usually-full-note";

type Props = {
  // Where the distances are measured from: the destination's name, or null
  // for the visitor's own location.
  place: string | null;
  // The destination's position, for a walking route from the garage to it.
  destination?: LatLng | null;
  suggestion: Suggestion | null;
  parkAndRide: ParkAndRideHint | null;
  // The clock the suggestion was made with (corrected by the server's time).
  now: number;
  // For planning a later arrival: every live garage, and where distances
  // are measured from. Without them there is no "Arriving:" picker.
  parkings?: Parking[];
  origin?: LatLng | null;
  // When the street beats a garage here (see lib/street-first.ts): the card
  // leads with the street and offers the garage for when it is full.
  street?: { reason: StreetFirstReason; spaces: StreetSpaces } | null;
  // The chance of a space per garage (lib/chance.ts), and how much busier
  // than usual the garages are right now, when known.
  chances?: Record<string, Chance | null>;
  busy?: { ratio: number; now: number } | null;
  // An extra line at the bottom of the panel (street parking at the
  // destination).
  children?: React.ReactNode;
};

// The short answer above the list: which garage to take, and why not the
// nearest one when that isn't it.
export function DestinationAdvice({
  place,
  destination = null,
  suggestion,
  parkAndRide,
  now,
  parkings,
  origin = null,
  street = null,
  chances = {},
  busy = null,
  children,
}: Props) {
  const [chosen, setChosen] = useState<Arrival | null>(null);
  // Once the chosen hour has come, the live advice is the answer again and
  // the picker shows "Now". The choice is dropped for good, so a clock that
  // is set back a little can't bring an expired plan back.
  if (chosen && now !== 0 && !isAhead(now, chosen)) setChosen(null);
  const arrival = chosen && now !== 0 && isAhead(now, chosen) ? chosen : null;
  const t = useTranslations("advice");
  // The street advice weighs today's live garage counts: it says nothing
  // about a later arrival, so the plan for that hour stands on its own.
  const streetNow = arrival ? null : street;
  const formatDistance = useFormatDistance();
  const walking = place !== null;
  const passed = suggestion?.passedOver ?? null;
  const best = suggestion?.best ?? null;
  // The last stretch: from the garage's door to where they are going.
  const walkUrl =
    place && destination && best && best.lat !== null && best.lng !== null
      ? `https://www.google.com/maps/dir/?${new URLSearchParams({
          api: "1",
          origin: `${best.lat.toFixed(5)},${best.lng.toFixed(5)}`,
          destination: `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`,
          travelmode: "walking",
        })}`
      : null;

  return (
    <section
      aria-label={place ? t("titleFor", { place }) : t("titleNearYou")}
      className="mt-4 rounded-xl border border-primary/40 bg-primary/[0.05] p-4"
    >
      <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-primary">
        <Sparkles className="size-3.5" aria-hidden />
        {place ? t("titleFor", { place }) : t("titleNearYou")}
      </p>

      {parkings && origin && now !== 0 ? (
        <ArrivalPicker now={now} value={arrival} onChange={setChosen} />
      ) : null}

      {now !== 0 ? (
        <CityDayNote
          date={arrival?.date ?? ghentHour(now).date}
          today={arrival === null || arrival.date === ghentHour(now).date}
          busyRatio={arrival ? null : (busy?.ratio ?? null)}
        />
      ) : null}

      {streetNow ? (
        <div className="mt-2">
          <p className="inline-flex items-center gap-1.5 font-heading text-xl font-bold tracking-tight">
            <ParkingCircle className="size-5 text-primary" aria-hidden />
            {t("street.title")}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t(`street.${streetNow.reason}`, {
              count: streetNow.reason === "free"
                ? streetNow.spaces.free + streetNow.spaces.disc
                : streetNow.spaces.total,
              radius: STREET_SPACES_RADIUS_M,
              minutes: suggestion ? walkingMinutes(suggestion.bestKm) : 0,
            })}{" "}
            {streetNow.reason === "free" && streetNow.spaces.disc > 0
              ? `${t("street.disc", { count: streetNow.spaces.disc })} `
              : null}
            {t("street.noLiveCount")}
          </p>
          {suggestion ? (
            <p className="mt-3 border-t border-primary/15 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("street.fallback")}
            </p>
          ) : null}
        </div>
      ) : null}

      {arrival && parkings && origin ? (
        <PlannedAdvice
          parkings={parkings}
          origin={origin}
          walking={walking}
          date={arrival.date}
          hour={arrival.hour}
          busy={busy}
        />
      ) : suggestion ? (
        <>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <Link
                href={`/parkings/${encodeURIComponent(suggestion.best.id)}`}
                className={cn(
                  "font-heading font-bold tracking-tight underline-offset-4 hover:underline",
                  streetNow ? "text-base" : "text-xl",
                )}
              >
                {suggestion.best.name}
              </Link>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {formatDistance(suggestion.bestKm, walking)} ·{" "}
                <span className="text-foreground">
                  {t("free", { count: suggestion.best.freeSpaces })}
                </span>
              </p>
              {chances[suggestion.best.id] ? (
                <ChanceLine chance={chances[suggestion.best.id]!} />
              ) : null}
            </div>
            <ParkingActions parking={suggestion.best} variant="compact" />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {passed
              ? passed.reason === "almostFull"
                ? t("passed.almostFull", {
                    name: passed.parking.name,
                    count: passed.parking.freeSpaces,
                  })
                : passed.reason === "fillingUp"
                  ? t("passed.fillingUp", {
                      name: passed.parking.name,
                      minutes: passed.minutesUntilFull ?? 30,
                    })
                  : passed.reason === "lowChance" && chances[passed.parking.id]
                    ? t("passed.lowChance", {
                        name: passed.parking.name,
                        percent: percent(chances[passed.parking.id]!),
                      })
                    : t(`passed.${passed.reason === "lowChance" ? "almostFull" : passed.reason}`, {
                        name: passed.parking.name,
                        count: passed.parking.freeSpaces,
                      })
              : t("nearestToo")}
          </p>
          {suggestion.longShot ? (
            <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-400">
              {t("longShot")}
            </p>
          ) : null}
          <UsuallyFullNote garageId={suggestion.best.id} now={now} />
          {walkUrl && place ? (
            <p className="mt-2">
              <a
                href={walkUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("walkRouteLabel", { garage: suggestion.best.name, place })}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                <Footprints className="size-3.5" aria-hidden />
                {t("walkRoute")}
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </p>
          ) : null}
          {/* With the street first, the garage already is plan B. */}
          {suggestion.runnerUp && !streetNow ? (
            <p className="mt-2 border-t border-primary/15 pt-2 text-xs text-muted-foreground">
              {t("runnerUp")}{" "}
              <Link
                href={`/parkings/${encodeURIComponent(suggestion.runnerUp.parking.id)}`}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {suggestion.runnerUp.parking.name}
              </Link>{" "}
              · {formatDistance(suggestion.runnerUp.km, walking)} ·{" "}
              <span className="text-foreground">
                {t("free", { count: suggestion.runnerUp.parking.freeSpaces })}
              </span>
              {chances[suggestion.runnerUp.parking.id]
                ? ` · ${t("chance.short", { percent: percent(chances[suggestion.runnerUp.parking.id]!) })}`
                : null}
            </p>
          ) : null}
        </>
      ) : streetNow ? null : (
        <p className="mt-2 text-sm text-muted-foreground">{t("none")}</p>
      )}

      {parkAndRide ? (
        <p className="mt-2 border-t border-primary/15 pt-2 text-xs text-muted-foreground">
          {t("parkAndRide")}{" "}
          <Link
            href={`/parkings/${encodeURIComponent(parkAndRide.id)}`}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {parkAndRide.name}
          </Link>{" "}
          · {formatDistance(parkAndRide.km)}
          {/* Today's count says nothing about a later arrival. */}
          {arrival ? null : " · "}
          {arrival ? null : parkAndRide.freeSpaces !== null ? (
            <span className="text-foreground">
              {t("free", { count: parkAndRide.freeSpaces })}
            </span>
          ) : (
            t("noLiveCount")
          )}
        </p>
      ) : null}
      {children}
    </section>
  );
}
