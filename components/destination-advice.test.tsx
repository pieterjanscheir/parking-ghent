// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Parking } from "@/lib/parkings.schema";
import messages from "@/messages/en.json";
import { DestinationAdvice } from "./destination-advice";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/use-typical-profile", () => ({ useTypicalProfile: () => null }));

// Thursday 10 December 2026 in Ghent (UTC+1).
const ghent = (time: string) => Date.parse(`2026-12-10T${time}:00+01:00`);

function advice(now: number) {
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Brussels">
      <DestinationAdvice
        place="Veldstraat"
        suggestion={null}
        parkAndRide={null}
        now={now}
        parkings={[]}
        origin={{ lat: 51.05, lng: 3.72 }}
      />
    </NextIntlClientProvider>
  );
}

const day = () => (screen.getByLabelText("Arriving:") as HTMLSelectElement).value;

describe("DestinationAdvice arrival", () => {
  afterEach(cleanup);

  it("drops an arrival for good once its hour has come", () => {
    const { rerender } = render(advice(ghent("09:30")));
    fireEvent.change(screen.getByLabelText("Arriving:"), { target: { value: "2026-12-10" } });
    expect(day()).toBe("2026-12-10"); // today, 10:00

    rerender(advice(ghent("10:00")));
    expect(day()).toBe("now");

    // The clock is set back a little: the expired plan stays gone.
    rerender(advice(ghent("09:55")));
    expect(day()).toBe("now");
  });
});

describe("DestinationAdvice street first", () => {
  afterEach(cleanup);

  const garage = {
    id: "loop",
    name: "P+R The Loop",
    freeSpaces: 134,
    lat: 51.03,
    lng: 3.69,
  } as unknown as Parking;

  it("leads with the street and offers the garage for when it is full", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Brussels">
        <DestinationAdvice
          place="Tramstraat"
          suggestion={{ best: garage, bestKm: 2, passedOver: null, runnerUp: { parking: garage, km: 2.4 } }}
          parkAndRide={null}
          now={0}
          street={{ reason: "free", spaces: { total: 83, free: 83, disc: 0 } }}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("Park on the street")).toBeTruthy();
    expect(screen.getByText(/About 83 free spaces within 300 m\./)).toBeTruthy();
    expect(screen.getByText("If the street is full")).toBeTruthy();
    expect(screen.getByText("P+R The Loop")).toBeTruthy();
    // The garage is plan B already: no second plan B.
    expect(screen.queryByText("Plan B if it's full:")).toBeNull();
  });

  it("says how many of the free spaces need a parking disc", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Brussels">
        <DestinationAdvice
          place="Tramstraat"
          suggestion={{ best: garage, bestKm: 0.3, passedOver: null, runnerUp: null }}
          parkAndRide={null}
          now={0}
          street={{ reason: "free", spaces: { total: 25, free: 5, disc: 20 } }}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText(/About 25 free spaces within 300 m\. 20 of them need a parking disc/)).toBeTruthy();
  });

  it("leaves the street advice out for a later arrival", () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Brussels">
        <DestinationAdvice
          place="Tramstraat"
          suggestion={{ best: garage, bestKm: 2, passedOver: null, runnerUp: null }}
          parkAndRide={null}
          now={ghent("09:30")}
          parkings={[]}
          origin={{ lat: 51.05, lng: 3.72 }}
          street={{ reason: "noGarage", spaces: { total: 40, free: 0, disc: 0 } }}
        />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("Park on the street")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Arriving:"), { target: { value: "2026-12-11" } });
    expect(screen.queryByText("Park on the street")).toBeNull();
  });
});
