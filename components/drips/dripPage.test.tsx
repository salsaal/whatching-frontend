import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Drip, DripReport } from "@/client-api/types/drips.type";

const getDrip = vi.fn();
const getDripReport = vi.fn();
const pauseDrip = vi.fn();
const resumeDrip = vi.fn();
const cancelDripStart = vi.fn();

vi.mock("next/router", () => ({
  useRouter: () => ({
    query: { dripId: "drip-1" },
    replace: vi.fn(),
    push: vi.fn()
  })
}));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/components/common/NoAccess", () => ({
  PermissionGate: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => <span>{children}</span>
}));
vi.mock("@/client-api/functions/drips", () => ({
  getDrip: () => getDrip(),
  getDripReport: () => getDripReport(),
  pauseDrip: () => pauseDrip(),
  resumeDrip: () => resumeDrip(),
  cancelDripStart: () => cancelDripStart(),
  archiveDrip: vi.fn(),
  deleteDrip: vi.fn()
}));
vi.mock("@/components/whatsapp/WhatsAppNumberSwitcher", () => ({
  useWhatsAppNumberContext: () => ({ numbers: [] })
}));
// The builder, people and dialogs have their own tests.
vi.mock("@/components/drips/DripBuilder", () => ({
  DripBuilder: ({ focusStep }: { focusStep?: number | null }) => (
    <p>Builder at message {String(focusStep ?? "none")}</p>
  )
}));
vi.mock("@/components/drips/DripPeople", () => ({
  DripPeople: () => <p>People</p>
}));
vi.mock("@/components/drips/DripAudienceDialog", () => ({
  DripAudienceDialog: () => null
}));

const { default: DripDetailPage } = await import("@/pages/drips/[dripId]");

const drip = (overrides: Partial<Drip> = {}): Drip => ({
  id: "drip-1",
  name: "New lead nurture",
  status: "active",
  state: "running",
  startsAt: null,
  pausedBy: null,
  pausedReason: null,
  pausedReasonText: null,
  pausedStep: null,
  phoneNumberId: "pn-1",
  steps: [
    {
      step: 1,
      templateId: "t1",
      templateName: "welcome",
      templateLanguage: "en",
      templateCategory: "UTILITY",
      hasStopButton: false,
      components: [],
      delayMinutes: 0
    },
    {
      step: 2,
      templateId: "t2",
      templateName: "tips",
      templateLanguage: "en",
      templateCategory: "UTILITY",
      hasStopButton: false,
      components: [],
      delayMinutes: 3 * 1440
    }
  ],
  sendWindow: { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" },
  trigger: { type: "tag_added", tag: "New Lead" },
  stopTags: [],
  onReply: "pause",
  stopOnReply: false,
  activatedAt: "2026-12-07T10:00:00.000Z",
  createdAt: "",
  updatedAt: "",
  contacts: { active: 0, completed: 0, stopped: 0, total: 0 },
  ...overrides
});

const report = (current: Drip): DripReport => ({
  drip: current,
  stopReasons: [],
  waiting: {},
  steps: []
});

const show = (current: Drip) => {
  getDrip.mockResolvedValue(current);
  getDripReport.mockResolvedValue(report(current));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      <DripDetailPage />
    </QueryClientProvider>
  );
};

afterEach(cleanup);
beforeEach(() => {
  [getDrip, getDripReport, pauseDrip, resumeDrip, cancelDripStart].forEach(
    (mock) => mock.mockReset()
  );
});

describe("the drip page header", () => {
  it("sums up the drip in one line, and waits for the first person", async () => {
    show(drip({ state: "waiting_for_people" }));
    expect(
      await screen.findByText(
        "Starts when someone gets the tag “New Lead” · 2 messages over 3 days · 10 am – 8 pm, India time · waits while they chat"
      )
    ).toBeTruthy();
    expect(screen.getByText("Waiting for people")).toBeTruthy();
    expect(
      screen.getByText(
        "Nobody yet. Add the tag “New Lead” to a contact to test it."
      )
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("shows when a scheduled drip starts, and cancels the start", async () => {
    cancelDripStart.mockResolvedValue(
      drip({ status: "draft", state: "draft" })
    );
    show(
      drip({
        trigger: { type: "manual" },
        onReply: "stop",
        state: "scheduled",
        startsAt: "2026-12-12T04:30:00.000Z"
      })
    );
    expect(await screen.findByText("Scheduled")).toBeTruthy();
    expect(
      screen.getByText(
        /Starts Sat 12 Dec, 10 am \(\s*India time\s*\)\. Nobody gets anything before then\./
      )
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel start" }));
    expect(
      await screen.findByText(
        "The drip goes back to a draft and nobody gets anything."
      )
    ).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Cancel start" });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(cancelDripStart).toHaveBeenCalled());
  });

  it("makes 'Fix message 2' the main action when a template needs a fix", async () => {
    show(
      drip({
        status: "paused",
        state: "needs_fix",
        pausedBy: "system",
        pausedReason: "template_paused",
        pausedStep: 2,
        pausedReasonText:
          "WhatsApp paused the template for message 2 because people blocked or reported it. Resume when WhatsApp makes it active again, or choose another template."
      })
    );
    expect(await screen.findByText("Needs a fix")).toBeTruthy();
    expect(
      screen.getByText(/WhatsApp paused the template for message 2/)
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Nobody misses this message. It goes out to them once it's fixed and you resume."
      )
    ).toBeTruthy();
    // One Resume, and it isn't the main button.
    expect(screen.getAllByRole("button", { name: /Resume/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Fix message 2/ }));
    expect(await screen.findByText("Builder at message 2")).toBeTruthy();
  });

  it("offers one Resume when you paused it", async () => {
    resumeDrip.mockResolvedValue(drip());
    show(
      drip({
        status: "paused",
        state: "paused",
        pausedBy: "user",
        pausedReason: "paused_by_owner",
        pausedReasonText: "You paused this drip."
      })
    );
    expect(
      await screen.findByText(
        "You paused this drip. Nobody gets messages while it's paused."
      )
    ).toBeTruthy();
    const resume = screen.getAllByRole("button", { name: /Resume/ });
    expect(resume).toHaveLength(1);
    fireEvent.click(resume[0]);
    await waitFor(() => expect(resumeDrip).toHaveBeenCalled());
  });

  it("says a drip you filled is done, without Pause", async () => {
    show(
      drip({
        trigger: { type: "manual" },
        onReply: "stop",
        state: "done",
        contacts: { active: 0, completed: 12, stopped: 2, total: 14 }
      })
    );
    expect(
      await screen.findByText("Done: everyone got every message.")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    expect(screen.getByRole("button", { name: /Add people/ })).toBeTruthy();
  });

  it("points an order drip without its store to the Store page", async () => {
    show(
      drip({
        trigger: { type: "order_placed" },
        state: "needs_fix",
        needsFixText:
          "Your store isn’t connected, so nobody new can join. Connect it again on the Store page."
      })
    );
    expect(await screen.findByText(/Your store isn’t connected/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open Store page" }).getAttribute("href")
    ).toBe("/store");
    // Still running for the people in it: Pause, but no Resume.
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Resume/ })).toBeNull();
  });
});

describe("a number whose WhatsApp connection ended", () => {
  it("points to the Overview page to reconnect it", async () => {
    show(
      drip({
        status: "paused",
        state: "needs_fix",
        pausedBy: "system",
        pausedReason: "whatsapp_disconnected",
        pausedReasonText:
          "WhatsApp stopped accepting messages from this number because its connection to Whatching ended. Reconnect it on the Overview page, then resume."
      })
    );
    expect(
      await screen.findByText(/its connection to Whatching ended/)
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Check the number" })
        .getAttribute("href")
    ).toBe("/overview");
  });
});

describe("a drip paused because people block a message's template", () => {
  it("names the message and offers Fix message 2", async () => {
    show(
      drip({
        status: "paused",
        state: "needs_fix",
        pausedBy: "system",
        pausedReason: "template_low_quality",
        pausedStep: 2,
        pausedReasonText:
          "Many people are blocking or reporting the template for message 2, so this drip is paused to protect your number. Choose another template for it, or resume when Meta rates it green again."
      })
    );
    expect(
      await screen.findByText(
        /blocking or reporting the template for message 2/
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Fix message 2/ }));
    expect(await screen.findByText("Builder at message 2")).toBeTruthy();
  });
});
