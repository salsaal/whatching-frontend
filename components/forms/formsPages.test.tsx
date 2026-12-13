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

import type { WhatsAppForm } from "@/client-api/types/forms.type";

// WhatsApp Forms: the plan gate, the editor's counters and limits, the
// publish result and the answers table.

const router = vi.hoisted(() => ({
  query: { formId: "f1" } as Record<string, string>,
  push: vi.fn(),
  events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() }
}));
const api = vi.hoisted(() => ({
  listForms: vi.fn(),
  listReadyMadeForms: vi.fn(),
  createForm: vi.fn(),
  getForm: vi.fn(),
  updateForm: vi.fn(),
  publishForm: vi.fn(),
  retireForm: vi.fn(),
  deleteForm: vi.fn(),
  listFormAnswers: vi.fn(),
  exportFormAnswers: vi.fn()
}));
const bookingsApi = vi.hoisted(() => ({
  listBookings: vi.fn(),
  getBookingAvailability: vi.fn(),
  createBooking: vi.fn(),
  updateBooking: vi.fn()
}));
// The ?tab the page opens with (null: none in the address).
const nuqsStart = vi.hoisted(() => ({ tab: "form" as string | null }));
// Permissions this person lacks (front desk: no Templates).
const denied = vi.hoisted(() => new Set<string>());
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn()
}));

vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("nuqs", async () => {
  const { useState } = await import("react");
  return {
    parseAsString: { withDefault: () => ({}) },
    useQueryState: (key: string) => {
      const [value, setValue] = useState<string | null>(
        key === "tab" ? nuqsStart.tab : null
      );
      return [value, async (next: string | null) => setValue(next)];
    }
  };
});
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: (permission: string) => !denied.has(permission),
    isLoading: false,
    permissionSchema: {},
    retry: vi.fn()
  })
}));
vi.mock("@/client-api/functions/forms", () => api);
vi.mock("@/client-api/functions/bookings", () => bookingsApi);
vi.mock("@/client-api/functions/organizations", () => ({
  getWhatsAppPhoneNumbers: async () => ({
    data: {
      phoneNumbers: [
        { wabaId: "waba_1", displayPhoneNumber: "+91 98765 43210" },
        { wabaId: "waba_2", displayPhoneNumber: "+91 91234 56789" }
      ]
    }
  })
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getTags: async () => ({ data: { tags: [{ name: "Callback" }] } })
}));

const { default: FormsPage } = await import("@/pages/forms/index");
const { default: FormPage } = await import("@/pages/forms/[formId]");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const form = (extra: Partial<WhatsAppForm> = {}): WhatsAppForm => ({
  id: "f1",
  kind: "callback",
  name: "Get a callback",
  title: "Get a callback",
  intro: "Leave your details and we’ll call you back.",
  fields: [
    { key: "name", type: "name", label: "Your name", required: true },
    {
      key: "best_time",
      type: "choice",
      label: "Best time to call",
      required: true,
      options: ["Morning", "Afternoon", "Evening"]
    }
  ],
  submitText: "Request a callback",
  buttonText: "Fill in",
  messageText: "Want us to call you? Fill in this short form.",
  thankYouText: "Thanks! We’ll call you back soon.",
  addTags: [],
  status: "draft",
  hasUnpublishedChanges: false,
  readyEverywhere: false,
  notReadyOn: [],
  publishErrors: [],
  responseCount: 0,
  lastResponseAt: null,
  ...extra
});

const renderPage = (page: ReactNode) =>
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
  Object.values(api).forEach((mock) => mock.mockReset());
  Object.values(bookingsApi).forEach((mock) => mock.mockReset());
  nuqsStart.tab = "form";
  denied.clear();
  Object.values(toasts).forEach((mock) => mock.mockReset());
  router.push.mockReset();
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Linen House",
      planTier: "pro",
      subscriptionStatus: "active"
    }
  } as never);
});
afterEach(() => cleanup());

describe("the Forms page", () => {
  it("on Basic, says Forms are on Pro and shows nothing else", async () => {
    api.listForms.mockResolvedValue({
      data: { forms: [], enabledForPlan: false }
    });
    renderPage(<FormsPage />);
    expect(await screen.findByText("Forms are on the Pro plan.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Upgrade to Pro" }).getAttribute("href")
    ).toBe("/plans");
    expect(screen.queryByRole("button", { name: /New form/ })).toBe(null);
    expect(api.listReadyMadeForms).not.toHaveBeenCalled();
  });

  it("lists each form with its state and answers", async () => {
    api.listForms.mockResolvedValue({
      data: {
        enabledForPlan: true,
        forms: [
          form({
            status: "published",
            readyEverywhere: false,
            notReadyOn: ["waba_2"],
            responseCount: 2,
            lastResponseAt: new Date().toISOString()
          })
        ]
      }
    });
    renderPage(<FormsPage />);
    expect(await screen.findByText("Get a callback")).toBeTruthy();
    expect(
      await screen.findByText("Not ready on +91 91234 56789")
    ).toBeTruthy();
    expect(screen.getByText("answers")).toBeTruthy();
    expect(screen.getByText("Last one today")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Live" })).toBeTruthy();
    expect(screen.queryByText(/waba_2/)).toBe(null);
  });
});

describe("the form editor", () => {
  it("counts characters and stops what's over the limit", async () => {
    api.getForm.mockResolvedValue({ data: { form: form() } });
    renderPage(<FormPage />);
    const label = (await screen.findAllByLabelText("Label"))[0];
    expect(screen.getByText("9/20")).toBeTruthy();

    fireEvent.change(label, {
      target: { value: "What should we call you please" }
    });
    const count = screen.getByText("30/20");
    expect(count.className).toContain("text-destructive");
    expect(screen.getByRole("alert").textContent).toContain(
      'The label "What should we call you please" can be at most 20 characters (now 30).'
    );
    expect(
      screen.getByRole("button", { name: "Save" }).hasAttribute("disabled")
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: "Publish" }).hasAttribute("disabled")
    ).toBe(true);
    // The preview follows what's typed.
    expect(
      within(screen.getByLabelText("Form preview")).getByText(
        "What should we call you please"
      )
    ).toBeTruthy();
  });

  it("edits a booking form's hours and services and saves them", async () => {
    const booking = {
      mode: "appointment" as const,
      services: [{ id: "service_1", name: "Haircut", minutes: 30 }],
      hours: { mon: [{ from: "10:00", to: "18:00" }] },
      stepMinutes: 30,
      capacity: 1,
      maxPartySize: 8,
      tableMinutes: 90,
      daysAhead: 30,
      minNoticeMinutes: 60,
      closedDates: [],
      timezone: "Asia/Kolkata"
    };
    const saved = form({
      kind: "appointment_booking",
      isBooking: true,
      fields: [
        { key: "name", type: "name", label: "Your name", required: true }
      ],
      thankYouText: "You’re booked: {booking}.",
      booking
    });
    api.getForm.mockResolvedValue({ data: { form: saved } });
    api.updateForm.mockImplementation(async (_id, content) => ({
      data: { form: { ...saved, ...content } }
    }));
    renderPage(<FormPage />);
    expect(await screen.findByText("Opening hours")).toBeTruthy();
    // The preview shows the booking questions and fills in {booking}.
    const preview = screen.getByLabelText("Form preview");
    expect(within(preview).getByText("Time (only free times)")).toBeTruthy();
    expect(
      screen.getByText("You’re booked: Haircut, Sat 14 Dec, 5:30 pm.")
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: "Open on Tuesday" }));
    fireEvent.click(screen.getByRole("button", { name: /Add service/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    // An unnamed service stops the save.
    expect(screen.getByRole("alert").textContent).toContain(
      "Service 2 needs a name."
    );
    fireEvent.change(screen.getByLabelText("Service 2 name"), {
      target: { value: "Beard trim" }
    });
    // The reminder: 1 day before unless changed; the preview shows it.
    expect(
      screen
        .getByRole("radio", { name: "1 day before" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(screen.getByText(/a reminder of your booking/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "2 hours before" }));
    expect(
      screen.getByText("Before the booking (2 hours before)")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateForm).toHaveBeenCalled());
    const sent = api.updateForm.mock.calls[0][1].booking;
    expect(sent.reminderHoursBefore).toBe(2);
    expect(sent.hours.tue).toEqual([{ from: "10:00", to: "18:00" }]);
    expect(sent.services).toEqual([
      { id: "service_1", name: "Haircut", minutes: 30 },
      { id: "service_2", name: "Beard trim", minutes: 30 }
    ]);
  });

  it("says where publishing failed, by number", async () => {
    api.getForm.mockResolvedValue({ data: { form: form() } });
    api.publishForm.mockResolvedValue({
      message:
        "Published on 1 of 2 WhatsApp accounts. WhatsApp found a problem in the form: the title.",
      data: {
        form: form({
          status: "published",
          notReadyOn: ["waba_2"],
          publishErrors: [
            {
              wabaId: "waba_2",
              message: "WhatsApp found a problem in the form: the title."
            }
          ]
        }),
        results: [
          { wabaId: "waba_1", ok: true },
          {
            wabaId: "waba_2",
            ok: false,
            error: "WhatsApp found a problem in the form: the title."
          }
        ]
      }
    });
    renderPage(<FormPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    await waitFor(() => expect(toasts.warning).toHaveBeenCalled());
    expect(toasts.warning).toHaveBeenCalledWith(
      "Published on 1 of 2 WhatsApp accounts. WhatsApp found a problem in the form: the title."
    );
    expect(
      await screen.findByText(
        "+91 91234 56789: WhatsApp found a problem in the form: the title."
      )
    ).toBeTruthy();
  });

  it("shows the backend's message when it's ready everywhere", async () => {
    api.getForm.mockResolvedValue({ data: { form: form() } });
    api.publishForm.mockResolvedValue({
      message: "Your form is ready to send.",
      data: {
        form: form({ status: "published", readyEverywhere: true }),
        results: [{ wabaId: "waba_1", ok: true }]
      }
    });
    renderPage(<FormPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith("Your form is ready to send.")
    );
    expect(await screen.findByText("Ready")).toBeTruthy();
  });

  it("warns that customers get the old version until it's published again", async () => {
    api.getForm.mockResolvedValue({
      data: {
        form: form({
          status: "published",
          readyEverywhere: true,
          hasUnpublishedChanges: true
        })
      }
    });
    renderPage(<FormPage />);
    expect(
      await screen.findByText(
        "Customers get the last published version until you publish again."
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Publish changes" })
    ).toBeTruthy();
  });
});

describe("the answers", () => {
  it("shows a row per answer, a column per field, and downloads a CSV", async () => {
    api.getForm.mockResolvedValue({
      data: { form: form({ status: "published", responseCount: 2 }) }
    });
    api.listFormAnswers.mockResolvedValue({
      data: {
        form: {
          id: "f1",
          name: "Get a callback",
          fields: [
            { key: "name", label: "Your name", type: "name" },
            { key: "best_time", label: "Best time to call", type: "choice" }
          ]
        },
        responses: [
          {
            id: "r1",
            receivedAt: new Date().toISOString(),
            contact: { id: "s1", name: "Asha Rao", phone: "919876543210" },
            conversationId: "c1",
            answers: [
              { key: "name", label: "Your name", value: "Asha" },
              { key: "best_time", label: "Best time to call", value: "Evening" }
            ]
          },
          {
            id: "r2",
            receivedAt: new Date().toISOString(),
            contact: null,
            conversationId: null,
            answers: [{ key: "name", label: "Your name", value: "Ravi" }]
          }
        ],
        hasMore: false,
        nextCursor: null
      }
    });
    const blob = new Blob(["a,b"]);
    api.exportFormAnswers.mockResolvedValue({
      blob,
      filename: "Get-a-callback-responses.csv"
    });
    const createObjectURL = vi.fn(() => "blob:answers");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });

    renderPage(<FormPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Answers (2)" }));
    const table = await screen.findByRole("table");
    const headers = within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent);
    expect(headers).toEqual([
      "Received",
      "Contact",
      "Your name",
      "Best time to call"
    ]);
    expect(
      within(table).getByRole("link", { name: "Asha Rao" }).getAttribute("href")
    ).toBe("/conversations?contact=s1");
    expect(within(table).getByText("Evening")).toBeTruthy();
    // Ravi left the best time empty.
    const raviRow = within(table)
      .getByText("Ravi")
      .closest("tr") as HTMLElement;
    expect(within(raviRow).getAllByText("–").length).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledWith(blob));
    expect(api.exportFormAnswers).toHaveBeenCalledWith("f1");
  });
});

const BOOKING_FORM = {
  id: "f1",
  name: "Salon bookings",
  kind: "appointment_booking" as const,
  status: "published" as const
};
const soonBooking = () => ({
  id: "b1",
  formId: "f1",
  status: "booked",
  source: "whatsapp",
  startAt: new Date(Date.now() + 60 * 1000).toISOString(),
  endAt: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
  when: "",
  summary: "Haircut",
  serviceName: "Haircut",
  partySize: null,
  name: "Asha",
  phoneNumber: "",
  note: "",
  answers: [],
  contactId: null,
  conversationId: null,
  createdAt: new Date().toISOString()
});
const bookingsOf = (bookings: unknown[] = []) => ({
  status: "success",
  data: { from: "", to: "", forms: [BOOKING_FORM], bookings }
});

describe("bookings inside Forms", () => {
  it("opens a published booking form on its bookings, with Edit form", async () => {
    nuqsStart.tab = null;
    api.getForm.mockResolvedValue({
      data: {
        form: form({
          kind: "appointment_booking",
          name: "Salon bookings",
          status: "published",
          readyEverywhere: true
        })
      }
    });
    bookingsApi.listBookings.mockResolvedValue(bookingsOf());
    renderPage(<FormPage />);
    const bookingsTab = await screen.findByRole("tab", { name: "Bookings" });
    expect(bookingsTab.getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByRole("button", { name: /Add booking/ }));
    fireEvent.click(screen.getByRole("tab", { name: "Edit form" }));
    expect(await screen.findByText("Title")).toBeTruthy();
  });

  it("opens a published form on its answers and a draft on the form", async () => {
    nuqsStart.tab = null;
    api.getForm.mockResolvedValue({
      data: { form: form({ status: "published", responseCount: 2 }) }
    });
    api.listFormAnswers.mockResolvedValue({
      data: {
        form: { id: "f1", name: "x", fields: [] },
        responses: [],
        hasMore: false,
        nextCursor: null
      }
    });
    renderPage(<FormPage />);
    const answers = await screen.findByRole("tab", { name: "Answers (2)" });
    expect(answers.getAttribute("aria-selected")).toBe("true");
    cleanup();
    api.getForm.mockResolvedValue({ data: { form: form() } });
    renderPage(<FormPage />);
    expect(await screen.findByText("Title")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBe(null);
  });

  it("shows today's bookings on a booking form's card", async () => {
    api.listForms.mockResolvedValue({
      data: {
        enabledForPlan: true,
        forms: [
          form({
            kind: "appointment_booking",
            name: "Salon bookings",
            status: "published",
            readyEverywhere: true
          })
        ]
      }
    });
    bookingsApi.listBookings.mockResolvedValue(bookingsOf([soonBooking()]));
    renderPage(<FormsPage />);
    expect(await screen.findByText("booking today")).toBeTruthy();
    expect(screen.getByText(/^Next: .* · Asha$/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Salon bookings/ }).getAttribute("href")
    ).toBe("/forms/f1");
  });

  it("lets front desk reach the bookings without Templates access", async () => {
    denied.add("templates:view");
    denied.add("templates:manage");
    bookingsApi.listBookings.mockResolvedValue(bookingsOf([soonBooking()]));
    renderPage(<FormsPage />);
    const card = await screen.findByRole("link", { name: /Salon bookings/ });
    expect(card.getAttribute("href")).toBe("/forms/f1");
    expect(api.listForms).not.toHaveBeenCalled();
    cleanup();
    renderPage(<FormPage />);
    expect(
      await screen.findByRole("heading", { name: "Salon bookings" })
    ).toBeTruthy();
    expect(await screen.findByText("Asha")).toBeTruthy();
    expect(api.getForm).not.toHaveBeenCalled();
  });
});
