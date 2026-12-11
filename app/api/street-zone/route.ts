import { parseLatLng } from "@/lib/geo";
import { fetchCarFreeAreas, isCarFree } from "@/lib/car-free";
import { fetchResidentZones, residentZoneAt } from "@/lib/resident-zones";
import { fetchStreetZones, zoneAt } from "@/lib/street-zones";

// Which street-parking zone a spot is in: /api/street-zone?at=51.05718,3.72077
// → { zone: { color: "red", url: "https://stad.gent/…" } | null, carFree: boolean | null,
//     residentZone: 6 | null }.
//
// `carFree` says the spot is in the circulation plan's car-free area. When
// that data can't be fetched it is null (unknown): the zone answer shouldn't
// fail for it, but nobody may read "unknown" as "you can drive there", and
// it is only cached briefly so the real answer comes back soon. Likewise `residentZone`, the number of
// the resident zone the spot is in: null when outside them or unavailable.
//
// The zones' outlines (about 300 KB) stay on the server; the browser only
// gets the answer for the one spot it asked about.
export async function GET(request: Request) {
  const point = parseLatLng(new URL(request.url).searchParams.get("at"));
  if (!point) {
    return Response.json({ error: "Expected ?at=<lat>,<lng> in the Ghent area" }, { status: 400 });
  }
  try {
    const [zones, carFreeAreas, residentZones] = await Promise.all([
      fetchStreetZones(),
      fetchCarFreeAreas().catch(() => null),
      fetchResidentZones().catch(() => []),
    ]);
    const zone = zoneAt(zones, point);
    return Response.json(
      {
        zone,
        carFree: carFreeAreas ? isCarFree(carFreeAreas, point) : null,
        residentZone: residentZoneAt(residentZones, point),
      },
      // The zones change a few times a year at most. An answer missing the
      // car-free check is kept only a minute.
      {
        headers: {
          "Cache-Control": carFreeAreas
            ? "public, max-age=3600, s-maxage=86400"
            : "public, max-age=60, s-maxage=60",
        },
      },
    );
  } catch {
    return Response.json({ error: "The street-parking zones are unavailable" }, { status: 502 });
  }
}
