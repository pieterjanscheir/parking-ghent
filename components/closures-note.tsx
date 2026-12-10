import { Construction } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ClosureSummary } from "@/lib/road-closures";

// "Road works on the way in: 2 closures on the recommended route; the last
// one ends on 5 January." Above the map on a car park's page. The map itself
// says that it draws the closed stretches in red, because only the
// OpenStreetMap map does: an embedded Google map can't.
//
// `count` counts closure permits, not streets, and `until` is when the last
// of them ends, so the copy says exactly that. "Partly open" is only added
// when none of them closes the street completely.
export function ClosuresNote({ count, anyFull, until }: ClosureSummary) {
  const t = useTranslations("closures");
  const format = useFormatter();
  return (
    <p
      role="note"
      className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm"
    >
      <Construction className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
      <span>
        <span className="font-medium">{t("title")}</span>{" "}
        {t("summary", {
          count,
          until: format.dateTime(until, {
            day: "numeric",
            month: "long",
            timeZone: "Europe/Brussels",
          }),
        })}
        {anyFull ? null : <> {t("partly", { count })}</>}
      </span>
    </p>
  );
}
