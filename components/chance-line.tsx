"use client";

import { Gauge } from "lucide-react";
import { useTranslations } from "next-intl";
import { percent, type Chance } from "@/lib/chance";
import { cn } from "@/lib/utils";

// "85% chance of a space · high confidence", and below it what that rests
// on: "Based on 4 comparable days. Only 1 of them was a day like this one."
// The figure is from lib/chance.ts.
export function ChanceLine({ chance, className }: { chance: Chance; className?: string }) {
  const t = useTranslations("advice.chance");
  const value = percent(chance);
  const firstKind = chance.kind.split("+")[0];
  return (
    <div className={cn("mt-1.5 text-xs", className)}>
      <p className="inline-flex items-center gap-1.5">
        <Gauge
          className={cn(
            "size-3.5 shrink-0",
            value >= 80
              ? "text-emerald-600 dark:text-emerald-400"
              : value >= 60
                ? "text-amber-600 dark:text-amber-400"
                : "text-red-600 dark:text-red-400",
          )}
          aria-hidden
        />
        <span className="font-medium text-foreground">{t("line", { percent: value })}</span>
        <span className="text-muted-foreground">· {t(`confidence.${chance.confidence}`)}</span>
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {chance.days > 0 ? t("basis", { count: chance.days }) : t("liveOnly")}
        {chance.days > 0 && chance.kind !== "" && chance.similarDays > 0
          ? ` ${t("similar", { count: chance.similarDays })}`
          : null}
        {chance.reason === "noSimilarDays" && firstKind
          ? ` ${t("noSimilar", { event: t(`kinds.${firstKind}`) })}`
          : chance.reason
            ? ` ${t(`reason.${chance.reason}`)}`
            : null}
      </p>
    </div>
  );
}
