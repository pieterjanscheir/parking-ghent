// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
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
