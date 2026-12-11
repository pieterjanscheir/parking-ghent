"use client";

import { useEffect, useState } from "react";
import { Ban, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatLatLng, type LatLng } from "@/lib/geo";
import { STREET_RATES_URL, ZONE_COLORS, type ZoneColor } from "@/lib/street-zones";
import { cn } from "@/lib/utils";

const DOT: Record<ZoneColor, string> = {
  red: "bg-red-500",
  orange: "bg-orange-400",
  yellow: "bg-yellow-300",
  green: "bg-emerald-400",
  blue: "bg-sky-400",
};

type Answer = {
  key: string;
  color: ZoneColor | null;
  url: string;
  // null when the car-free check was unavailable.
  carFree: boolean | null;
  residentZone: number | null;
};

function readAnswer(key: string, json: unknown): Answer {
  const body = json as {
    zone?: { color?: unknown; url?: unknown } | null;
    carFree?: unknown;
    residentZone?: unknown;
  } | null;
  const zone = body?.zone;
  const color = ZONE_COLORS.find((c) => c === zone?.color) ?? null;
  const url =
    typeof zone?.url === "string" && zone.url.startsWith("https://stad.gent/")
      ? zone.url
      : STREET_RATES_URL;
  const residentZone =
    typeof body?.residentZone === "number" && Number.isInteger(body.residentZone)
      ? body.residentZone
      : null;
  return { key, color, url, carFree: typeof body?.carFree === "boolean" ? body.carFree : null, residentZone };
}

// The street-parking zone at a spot, from /api/street-zone. null while
// loading, and when it can't be fetched.
export function useStreetZone(at: LatLng): Answer | null {
  const key = formatLatLng(at);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/street-zone?at=${encodeURIComponent(key)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: unknown) => setAnswer(readAnswer(key, json)))
      .catch(() => {
        /* aborted, offline or unavailable: stay silent */
      });
    return () => controller.abort();
  }, [key]);

  // An answer for an earlier destination doesn't apply to this one.
  return answer && answer.key === key ? answer : null;
}

// "Street parking at Gravensteen: red zone (paid)" — which of the city's
// street-parking zones the destination is in, with a link to the city's
// rates. Shows nothing until the answer is in, and nothing if it can't be
// fetched: it is a footnote, not worth an error message.
//
// When the destination is in the car-free area, a warning goes above it:
// the visitor can't drive there and has to park and walk. Not for a spot
// with a `label` (where they parked): they are already there.
//
// Then the resident zone, for Ghent residents: their residents' permit only
// counts in the zone they live in.
//
// `label` replaces the "Street parking at …:" lead-in, for a spot that has
// no name (where the visitor parked).
export function StreetZoneNote({
  place = "",
  label,
  at,
  className,
}: {
  place?: string;
  label?: string;
  at: LatLng;
  className?: string;
}) {
  const t = useTranslations("street");
  const answer = useStreetZone(at);
  if (!answer) return null;
  const note = (
    <p
      className={cn(
        "text-muted-foreground",
        className ?? "mt-2 border-t border-primary/15 pt-2 text-xs",
      )}
    >
      {label ?? t("label", { place })}{" "}
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
        {answer.color ? (
          <span aria-hidden className={cn("size-2 rounded-full", DOT[answer.color])} />
        ) : null}
        {answer.color ? t(`zones.${answer.color}`) : t("none")}
      </span>
      {answer.color ? (
        <>
          {" · "}
          <a
            href={answer.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
          >
            {t("rates")}
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </>
      ) : null}
      {answer.residentZone !== null ? (
        <> · {t("residentZone", { zone: answer.residentZone })}</>
      ) : null}
    </p>
  );
  if (answer.carFree !== true || label) return note;
  return (
    <>
      <p className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs text-foreground">
        <Ban className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden />
        <span>{t("carFree", { place })}</span>
      </p>
      {note}
    </>
  );
}
