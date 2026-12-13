import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Booking } from "@/client-api/types/bookings.type";

// Bookings: the day list, status changes, cancel with a check, the empty
// and plan states, and Add booking with live free times.

const bookingsApi = vi.hoisted(() => ({
  listBookings: vi.fn(),
  getBookingAvailability: vi.fn(),
  createBooking: vi.fn(),
  updateBooking: vi.fn()
}));
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn()
}));
const permissions = vi.hoisted(() => ({ canChange: true }));

vi.mock("next/router", () => ({
  useRouter: () => ({
    query: {},
    push: vi.fn(),
    events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() }
  })
}));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("nuqs", async () => {
  const { useState } = await import("react");
  return {
    parseAsString: {
      withDefault: (value: string) => ({ value })
    },
    useQueryState: (_key: string, parser: { value: string }) => {
      const [value, setValue] = useState(parser.value);
      return [
        value,
        async (next: string | null) => setValue(next ?? parser.value)
      ];
    }
  };
});
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/components/common/NoAccess", () => ({
  PermissionGate: ({ children }: { children: ReactNode }) => <>{children}</>,
  LockedButton: ({ children }: { children: ReactNode }) => (
    <button disabled>{children}</button>
  )
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: (permission: string) =>
      permission === "conversations:reply" ? permissions.canChange : true
  })
}));
vi.mock("@/client-api/functions/bookings", () => bookingsApi);

const { FormBookings } = await import("@/components/bookings/FormBookings");
const { TodayBookings } = await import("@/components/overview/TodayBookings");
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { addDays, dateKeyOf, dayText } = await import("@/lib/bookings");

const today = dateKeyOf(new Date());
// 5:30 pm India time today.
const at = (dateKey: string, hhmm: string) =>
  new Date(Date.parse(`${dateKey}T${hhmm}:00.000+05:30`)).toISOString();

const booking = (extra: Partial<Booking> = {}): Booking => ({
  id: "b1",
  formId: "f1",
  status: "booked",
  source: "whatsapp",
  startAt: at(today, "17:30"),
  endAt: at(today, "18:00"),
  when: "5:30 pm",
  summary: "Haircut, today, 5:30 pm",
  serviceName: "Haircut",
  partySize: null,
  name: "Asha",
  phoneNumber: "+91 98765 43210",
  note: "",
  answers: [
    { key: "name", label: "Your name", value: "Asha" },
    { key: "stylist", label: "Stylist", value: "Ravi" }
  ],
  contactId: "c1",
  conversationId: "v1",
  createdAt: today,
  ...extra
});

const listOf = (bookings: Booking[], forms = [FORM]) => ({
  status: "success",
  data: { from: today, to: addDays(today, 6), forms, bookings }
});
const FORM = {
  id: "f1",
  name: "Salon bookings",
  kind: "appointment_booking" as const,
  status: "published" as const
};

const renderPage = (page: ReactNode = <FormBookings formId="f1" />) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false }
          }
        })
      }
    >
      {page}
    </QueryClientProvider>
  );

beforeEach(() => {
  Object.values(bookingsApi).forEach((mock) => mock.mockReset());
  Object.values(toasts).forEach((mock) => mock.mockReset());
  permissions.canChange = true;
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Salon" } as never
  });
});
afterEach(cleanup);

describe("Bookings in a form", () => {
  it("lists bookings by day with what the team needs", async () => {
    bookingsApi.listBookings.mockResolvedValue(
      listOf([
        booking(),
        booking({
          id: "b2",
          name: "Kabir",
          startAt: at(addDays(today, 1), "10:00"),
          endAt: at(addDays(today, 1), "10:30"),
          source: "team",
          note: "Bring photos"
        })
      ])
    );
    renderPage();
    const todaySection = await screen.findByRole("region", { name: "Today" });
    expect(within(todaySection).getByText("Asha")).toBeTruthy();
    expect(within(todaySection).getByText("5:30 pm")).toBeTruthy();
    expect(within(todaySection).getByText("Haircut")).toBeTruthy();
    expect(within(todaySection).getByText("Ravi")).toBeTruthy();
    expect(
      within(todaySection)
        .getByRole("link", { name: "Chat with Asha" })
        .getAttribute("href")
    ).toBe("/conversations?conversation=v1");
    const tomorrow = screen.getByRole("region", { name: "Tomorrow" });
    expect(within(tomorrow).getByText("Added by your team")).toBeTruthy();
    expect(within(tomorrow).getByText("Bring photos")).toBeTruthy();
    expect(screen.getByText("2 booked")).toBeTruthy();
    expect(bookingsApi.listBookings).toHaveBeenCalledWith({
      from: today,
      to: addDays(today, 6),
      formId: "f1"
    });
  });

  it("shows times in the zone the server counted days in", async () => {
    const response = listOf([booking()]);
    bookingsApi.listBookings.mockResolvedValue({
      ...response,
      data: { ...response.data, timezone: "Europe/London" }
    });
    renderPage();
    // 5:30 pm India time is 12 pm in London in December.
    expect(await screen.findByText("12 pm")).toBeTruthy();
  });

  it("marks Done and Didn't come, and undoes", async () => {
    bookingsApi.listBookings.mockResolvedValue(listOf([booking()]));
    bookingsApi.updateBooking.mockResolvedValue({
      status: "success",
      data: booking({ status: "no_show" })
    });
    renderPage();
    const button = await screen.findByRole("button", { name: /Didn't come/ });
    bookingsApi.listBookings.mockResolvedValue(
      listOf([booking({ status: "no_show" })])
    );
    fireEvent.click(button);
    await waitFor(() =>
      expect(bookingsApi.updateBooking).toHaveBeenCalledWith("b1", {
        status: "no_show"
      })
    );
    expect(await screen.findByRole("button", { name: "Undo" })).toBeTruthy();
    expect(screen.getByText("Didn't come")).toBeTruthy();
  });

  it("asks before cancelling", async () => {
    bookingsApi.listBookings.mockResolvedValue(listOf([booking()]));
    bookingsApi.updateBooking.mockResolvedValue({
      status: "success",
      data: booking({ status: "cancelled" })
    });
    renderPage();
    fireEvent.pointerDown(
      await screen.findByRole("button", { name: "More for Asha" }),
      { button: 0, ctrlKey: false }
    );
    fireEvent.click(await screen.findByText("Cancel booking"));
    expect(bookingsApi.updateBooking).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/They aren.t told/)).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Cancel booking" })
    );
    await waitFor(() =>
      expect(bookingsApi.updateBooking).toHaveBeenCalledWith("b1", {
        status: "cancelled"
      })
    );
  });

  it("marks a sent reminder and a cancel from the customer", async () => {
    bookingsApi.listBookings.mockResolvedValue(
      listOf([
        booking({
          reminder: { sent: true, sentAt: today, note: null }
        }),
        booking({
          id: "b2",
          name: "Kabir",
          reminder: {
            sent: false,
            sentAt: null,
            note: "No reminder: this booking has no WhatsApp chat."
          }
        }),
        booking({
          id: "b3",
          name: "Meera",
          status: "cancelled",
          cancelledBy: "customer"
        })
      ])
    );
    renderPage();
    expect(await screen.findByText("Reminder sent")).toBeTruthy();
    expect(
      screen.getByText("No reminder").closest("[title]")?.getAttribute("title")
    ).toBe("No reminder: this booking has no WhatsApp chat.");
    fireEvent.click(screen.getByRole("switch"));
    expect(await screen.findByText("Cancelled by the customer")).toBeTruthy();
  });

  it("hides changes from people who can't reply", async () => {
    permissions.canChange = false;
    bookingsApi.listBookings.mockResolvedValue(listOf([booking()]));
    renderPage();
    await screen.findByText("Asha");
    expect(screen.queryByRole("button", { name: /Done/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "More for Asha" })).toBeNull();
  });

  it("shows today's bookings on Overview, one click from the form", async () => {
    const soon = new Date(Date.now() + 60 * 1000).toISOString();
    bookingsApi.listBookings.mockResolvedValue(
      listOf([
        booking({ startAt: soon }),
        booking({ id: "b2", status: "cancelled", name: "Kabir" })
      ])
    );
    renderPage(<TodayBookings />);
    const link = await screen.findByRole("link", { name: /booking today/ });
    expect(link.getAttribute("href")).toBe("/forms/f1");
    expect(within(link).getByText("1")).toBeTruthy();
    expect(within(link).getByText(/^Next: .* · Asha · Haircut$/)).toBeTruthy();
    expect(bookingsApi.listBookings).toHaveBeenCalledWith({
      from: today,
      to: addDays(today, 6)
    });
  });

  it("on a quiet day, shows what's next this week instead of a zero", async () => {
    const later = at(addDays(today, 2), "12:00");
    bookingsApi.listBookings.mockResolvedValue(
      listOf([booking({ startAt: later, endAt: later, serviceName: "Call" })])
    );
    renderPage(<TodayBookings />);
    const link = await screen.findByRole("link", {
      name: /booking in the next 7 days/
    });
    expect(link.getAttribute("href")).toBe("/forms/f1");
    expect(
      within(link).getByText(
        `None today. Next: ${dayText(addDays(today, 2))}, 12 pm · Asha · Call`
      )
    ).toBeTruthy();
  });

  it("leaves Overview alone without a published booking form", async () => {
    bookingsApi.listBookings.mockResolvedValue(
      listOf([], [{ ...FORM, status: "draft" as never }])
    );
    const { container } = renderPage(<TodayBookings />);
    await waitFor(() => expect(bookingsApi.listBookings).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("shows the plan line on Basic", async () => {
    bookingsApi.listBookings.mockRejectedValue({
      response: { status: 403, data: { message: "Forms are on Pro." } }
    });
    renderPage();
    expect(
      await screen.findByText("Bookings are on the Pro plan.")
    ).toBeTruthy();
  });

  it("adds a booking from the free times", async () => {
    bookingsApi.listBookings.mockResolvedValue(listOf([]));
    bookingsApi.getBookingAvailability.mockResolvedValue({
      status: "success",
      data: {
        date: today,
        times: [
          { id: "17:00", title: "5 pm" },
          { id: "17:30", title: "5:30 pm" }
        ],
        services: [{ id: "service_1", name: "Haircut", minutes: 30 }],
        maxPartySize: 8,
        mode: "appointment"
      }
    });
    bookingsApi.createBooking.mockResolvedValue({
      status: "success",
      data: booking()
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Add booking/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      await within(dialog).findByRole("radio", { name: "5:30 pm" })
    );
    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: " Asha " }
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add booking" })
    );
    await waitFor(() =>
      expect(bookingsApi.createBooking).toHaveBeenCalledWith({
        formId: "f1",
        date: today,
        time: "17:30",
        serviceId: "service_1",
        name: "Asha"
      })
    );
    expect(toasts.success).toHaveBeenCalledWith(
      "Booked: Haircut, today, 5:30 pm."
    );
  });

  it("refreshes the times when one was just taken", async () => {
    bookingsApi.listBookings.mockResolvedValue(listOf([]));
    bookingsApi.getBookingAvailability.mockResolvedValue({
      status: "success",
      data: {
        date: today,
        times: [{ id: "17:30", title: "5:30 pm" }],
        services: [{ id: "service_1", name: "Haircut", minutes: 30 }],
        maxPartySize: 8,
        mode: "appointment"
      }
    });
    bookingsApi.createBooking.mockRejectedValue({
      response: {
        status: 409,
        data: { message: "That time is taken. Pick another." }
      }
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Add booking/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      await within(dialog).findByRole("radio", { name: "5:30 pm" })
    );
    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: "Asha" }
    });
    const calls = bookingsApi.getBookingAvailability.mock.calls.length;
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add booking" })
    );
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith(
        "That time is taken. Pick another."
      )
    );
    await waitFor(() =>
      expect(
        bookingsApi.getBookingAvailability.mock.calls.length
      ).toBeGreaterThan(calls)
    );
  });
});
