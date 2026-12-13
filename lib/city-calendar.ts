import { weekdayOf } from "./arrival";

// Days in Ghent when the city-centre garages behave differently from a normal
// day of that weekday: the Christmas market fills them every evening, a
// shopping Sunday looks more like a Saturday, a public holiday more like a
// Sunday, and school holidays take the edge off weekday mornings.
//
// The prediction uses this to compare like with like (a Christmas-market
// Sunday with earlier Christmas-market Sundays, not with a quiet Sunday in
// March) and the pages use it for a one-line note such as "Christmas market
// today".
//
// There is no reliable machine feed for this: the city's open-data road-works
// and events set (GIPOD) covers all of Flanders and is mostly noise for us. So
// it is a short list, kept by hand. Where the dates came from (checked
// December 2026):
// - Christmas market ("Winter in Gent"): visit.gent.be. From 2026 on it runs
//   until the last Sunday of the Christmas school holidays (city decision of
//   2025). The 2027 edition isn't announced yet: its dates follow that pattern.
// - Shopping Sundays: stad.gent lists the "shop-op zondag" (the first Sunday
//   of every month) and the extra December Sundays. Only up to 3 January 2027
//   was published; later ones follow the same pattern. The city sets no hours
//   (shops choose); 13:00 to 18:00 is when most centre shops are open.
// - Public holidays: belgium.be; the moving ones (Easter Monday, Ascension,
//   Whit Monday) checked against the Flemish school calendar.
// - School holidays: vlaanderen.be, the official Flemish dates for 2026-2027
//   and 2027-2028.
// - Gentse Feesten: gentsefeesten.stad.gent.
// - Sales: brussels.be gives the start of the 2027 winter sales. The summer
//   sales normally start on 1 July, but in May 2026 the Council of State found
//   the fixed sales periods at odds with EU law, so that one may not hold.
// - Light festival: none. It is held about every three years (last in 2024),
//   but the city has budgeted the next big light or music show for 2029.
//
// Entries marked `estimated` aren't published yet. The list runs to the end of
// 2027 and needs an update every year (around November, when the city
// publishes the next Christmas market and shopping Sundays).

export type CityEventKind =
  | "christmasMarket"
  | "shoppingSunday"
  | "publicHoliday"
  | "schoolHoliday"
  | "gentseFeesten"
  | "lightFestival"
  | "sales";
// How strongly it changes parking in the centre.
export type CityEventImpact = "high" | "medium" | "low";
export type CityEvent = {
  // Stable, e.g. "winter-in-gent-2026".
  id: string;
  kind: CityEventKind;
  // First and last day in Ghent, inclusive ("2026-12-03").
  from: string;
  to: string;
  impact: CityEventImpact;
  // Only these hours matter (Ghent local, start inclusive, end exclusive).
  hours?: { from: number; to: number };
  // Dates not yet officially published.
  estimated?: boolean;
  // Where the dates were checked.
  source: string;
};

const SOURCES = {
  christmasMarket: "https://visit.gent.be/nl/agenda/kerstmarkt",
  shoppingSunday:
    "https://stad.gent/nl/puur-gent/acties-evenementen-en-wedstrijden-voor-gentse-handelaars/koopzondagen-info-voor-handelaars",
  shoppingSundayPattern: "https://visit.gent.be/en/calendar/sunday-shopping",
  publicHoliday: "https://www.belgium.be/nl/over_belgie/land/belgie_in_een_notendop/feestdagen",
  schoolHoliday:
    "https://www.vlaanderen.be/onderwijs-en-vorming/wat-mag-en-moet-op-school/schoolvakanties-vrije-dagen-en-afwezigheden/schoolvakanties",
  gentseFeesten: "https://gentsefeesten.stad.gent/nl",
  sales: "https://www.brussels.be/sales",
};

const shoppingSunday = (date: string, estimated = false): CityEvent => ({
  id: `shopping-sunday-${date}`,
  kind: "shoppingSunday",
  from: date,
  to: date,
  impact: "high",
  hours: { from: 13, to: 18 },
  ...(estimated ? { estimated } : {}),
  source: estimated ? SOURCES.shoppingSundayPattern : SOURCES.shoppingSunday,
});

const publicHoliday = (date: string, name: string): CityEvent => ({
  id: `${name}-${date.slice(0, 4)}`,
  kind: "publicHoliday",
  from: date,
  to: date,
  impact: "medium",
  source: SOURCES.publicHoliday,
});

const schoolHoliday = (id: string, from: string, to: string): CityEvent => ({
  id,
  kind: "schoolHoliday",
  from,
  to,
  impact: "low",
  source: SOURCES.schoolHoliday,
});

export const CITY_EVENTS: readonly CityEvent[] = [
  publicHoliday("2026-11-01", "all-saints"),
  shoppingSunday("2026-11-01"),
  schoolHoliday("autumn-holiday-2026", "2026-11-02", "2026-11-08"),
  publicHoliday("2026-11-11", "armistice"),
  {
    id: "winter-in-gent-2026",
    kind: "christmasMarket",
    from: "2026-12-03",
    to: "2027-01-03",
    impact: "high",
    source: SOURCES.christmasMarket,
  },
  shoppingSunday("2026-12-06"),
  shoppingSunday("2026-12-13"),
  shoppingSunday("2026-12-20"),
  schoolHoliday("christmas-holiday-2026", "2026-12-21", "2027-01-03"),
  publicHoliday("2026-12-25", "christmas"),
  shoppingSunday("2026-12-27"),
  publicHoliday("2027-01-01", "new-year"),
  {
    id: "winter-sales-2027",
    kind: "sales",
    from: "2027-01-02",
    to: "2027-01-04",
    impact: "medium",
    source: SOURCES.sales,
  },
  shoppingSunday("2027-01-03"),
  shoppingSunday("2027-02-07", true),
  schoolHoliday("krokus-holiday-2027", "2027-02-08", "2027-02-14"),
  shoppingSunday("2027-03-07", true),
  publicHoliday("2027-03-29", "easter-monday"),
  schoolHoliday("easter-holiday-2027", "2027-03-29", "2027-04-11"),
  shoppingSunday("2027-04-04", true),
  publicHoliday("2027-05-01", "labour-day"),
  shoppingSunday("2027-05-02", true),
  publicHoliday("2027-05-06", "ascension"),
  publicHoliday("2027-05-17", "whit-monday"),
  shoppingSunday("2027-06-06", true),
  schoolHoliday("summer-holiday-2027", "2027-07-01", "2027-08-31"),
  {
    id: "summer-sales-2027",
    kind: "sales",
    from: "2027-07-01",
    to: "2027-07-03",
    impact: "medium",
    estimated: true,
    source: SOURCES.sales,
  },
  shoppingSunday("2027-07-04", true),
  {
    id: "gentse-feesten-2027",
    kind: "gentseFeesten",
    from: "2027-07-16",
    to: "2027-07-25",
    impact: "high",
    source: SOURCES.gentseFeesten,
  },
  publicHoliday("2027-07-21", "national-day"),
  shoppingSunday("2027-08-01", true),
  publicHoliday("2027-08-15", "assumption"),
  shoppingSunday("2027-09-05", true),
  shoppingSunday("2027-10-03", true),
  publicHoliday("2027-11-01", "all-saints"),
  schoolHoliday("autumn-holiday-2027", "2027-11-01", "2027-11-07"),
  shoppingSunday("2027-11-07", true),
  publicHoliday("2027-11-11", "armistice"),
  {
    id: "winter-in-gent-2027",
    kind: "christmasMarket",
    from: "2027-12-02",
    to: "2028-01-09",
    impact: "high",
    estimated: true,
    source: SOURCES.christmasMarket,
  },
  shoppingSunday("2027-12-05", true),
  shoppingSunday("2027-12-12", true),
  shoppingSunday("2027-12-19", true),
  publicHoliday("2027-12-25", "christmas"),
  shoppingSunday("2027-12-26", true),
  schoolHoliday("christmas-holiday-2027", "2027-12-27", "2028-01-09"),
];

// All events covering that date. Dates as "YYYY-MM-DD" compare as strings.
// With an hour, an event with set hours (a shopping Sunday's 13:00–18:00)
// only counts inside them: at 09:00 that Sunday is still an ordinary Sunday.
export function eventsOn(date: string, hour?: number): CityEvent[] {
  return CITY_EVENTS.filter(
    (event) =>
      event.from <= date &&
      date <= event.to &&
      (hour === undefined || !event.hours || (event.hours.from <= hour && hour < event.hours.to)),
  );
}

const SUNDAY = 6;

// The weekday (Monday 0 … Sunday 6) the day behaves like for parking: shops
// and offices are closed on a public holiday, so it looks like a Sunday.
export function behavesLike(date: string): number {
  return eventsOn(date).some((event) => event.kind === "publicHoliday") ? SUNDAY : weekdayOf(date);
}

// What kind of special day this is, to compare like with like: the kinds of
// the events that really change the numbers (medium or high impact), sorted
// and joined, or "" for an ordinary day. School holidays (low impact) only
// show when they are the only thing going on, so a quiet holiday week is still
// told apart from term time. With an hour, only events on at that hour count
// (see eventsOn).
export function dayKindKey(date: string, hour?: number): string {
  const events = eventsOn(date, hour);
  const notable = events.filter((event) => event.impact !== "low");
  if (notable.length > 0) return [...new Set(notable.map((event) => event.kind))].sort().join("+");
  return events.some((event) => event.kind === "schoolHoliday") ? "schoolHoliday" : "";
}

const IMPACT_RANK: Record<CityEventImpact, number> = { high: 0, medium: 1, low: 2 };
const KIND_RANK: Record<CityEventKind, number> = {
  christmasMarket: 0,
  gentseFeesten: 1,
  lightFestival: 2,
  shoppingSunday: 3,
  publicHoliday: 4,
  sales: 5,
  schoolHoliday: 6,
};

// The one to mention when several fall on the same day: the biggest impact
// first, then the one people know best.
export function pickHeadline(events: readonly CityEvent[]): CityEvent | null {
  let best: CityEvent | null = null;
  for (const event of events) {
    if (
      !best ||
      IMPACT_RANK[event.impact] < IMPACT_RANK[best.impact] ||
      (IMPACT_RANK[event.impact] === IMPACT_RANK[best.impact] && KIND_RANK[event.kind] < KIND_RANK[best.kind])
    ) {
      best = event;
    }
  }
  return best;
}

// The most notable event that day, or null: for a one-line note in the UI.
export function headlineEvent(date: string): CityEvent | null {
  return pickHeadline(eventsOn(date));
}
