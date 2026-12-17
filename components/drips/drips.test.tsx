import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Drip, DripReport } from "@/client-api/types/drips.type";
import type { MessageTemplate } from "@/client-api/types/templates.type";

// Radix measures itself; jsdom has neither of these.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;

const createDrip = vi.fn();
const updateDrip = vi.fn();
const startDrip = vi.fn();
const previewDripAudience = vi.fn();
const listDripContacts = vi.fn();
const listContactDrips = vi.fn();
const removeDripContact = vi.fn();
const addDripContacts = vi.fn();
const updateSubscriber = vi.fn();

// The server's defaults for a new drip (0–24 since 18 Dec: no hours).
const serverDefaults = vi.hoisted(() => ({
  sendWindow: { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" }
}));
vi.mock("@/client-api/functions/drips", () => ({
  createDrip: (payload: unknown) => createDrip(payload),
  updateDrip: (args: unknown) => updateDrip(args),
  startDrip: (args: unknown) => startDrip(args),
  addDripContacts: (args: unknown) => addDripContacts(args),
  listDrips: () =>
    Promise.resolve({
      drips: [],
      defaults: {
        sendWindow: serverDefaults.sendWindow,
        rejoinAfterDays: 30
      }
    }),
  previewDripAudience: (args: unknown) => previewDripAudience(args),
  listDripContacts: (id: string, params: unknown) =>
    listDripContacts(id, params),
  listContactDrips: (id: string) => listContactDrips(id),
  removeDripContact: (args: unknown) => removeDripContact(args)
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getSubscriberById: vi.fn(),
  getAllSubscribers: vi.fn(),
  getTags: () =>
    Promise.resolve({
      status: "success",
      data: { tags: [{ name: "Lead" }, { name: "Purchased" }] }
    }),
  updateSubscriber: (args: unknown) => updateSubscriber(args)
}));

const template = (
  overrides: Partial<MessageTemplate> & Pick<MessageTemplate, "templateId">
): MessageTemplate => ({
  _id: overrides.templateId,
  orgId: "org-1",
  name: "template",
  language: "en_US",
  category: "MARKETING",
  status: "APPROVED",
  components: [{ type: "BODY", text: "Hello" }],
  wabaId: "waba-1",
  createdAt: "",
  updatedAt: "",
  ...overrides
});

const TEMPLATES = [
  template({
    templateId: "meta-1",
    name: "welcome_offer",
    components: [{ type: "BODY", text: "Hi {{1}}, 10% off today." }]
  }),
  template({
    templateId: "meta-2",
    name: "order_tips",
    category: "UTILITY"
  }),
  template({
    templateId: "meta-3",
    name: "header_variable",
    components: [
      { type: "HEADER", format: "TEXT", text: "Hi {{1}}" },
      { type: "BODY", text: "Hello" }
    ]
  })
];

vi.mock("@/client-api/functions/templates", () => ({
  getAllTemplates: () =>
    Promise.resolve({
      status: "success",
      results: TEMPLATES.length,
      data: { templates: TEMPLATES }
    })
}));

const NUMBER = {
  _id: "n1",
  id: "n1",
  orgId: "org-1",
  wabaId: "waba-1",
  phoneNumberId: "pn-1",
  displayPhoneNumber: "+91 98765 43210",
  status: "active",
  connectionStatus: "ready",
  isDefault: true
};

vi.mock("@/components/whatsapp/WhatsAppNumberSwitcher", () => ({
  isUsableWhatsAppNumber: () => true,
  useWhatsAppNumberContext: () => ({
    numbers: [NUMBER],
    effectiveNumber: NUMBER
  })
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ can: () => true, isLoading: false })
}));
// The store's status ("connected" turns on the order choices), and the ads.
const store: { status?: string } = {};
vi.mock("@/hooks/useStore", () => ({
  useStore: () => ({
    data: store.status
      ? { data: { connection: { status: store.status } } }
      : undefined
  })
}));
const ads: { list: Array<{ sourceId: string; label: string }> } = {
  list: []
};
vi.mock("@/client-api/functions/campaigns", () => ({
  listCampaigns: () =>
    Promise.resolve({ status: "success", data: { campaigns: ads.list } })
}));
const leadForms = vi.hoisted(() => ({
  available: true,
  list: [] as Array<{ formId: string; name: string; missing: boolean }>
}));
vi.mock("@/client-api/functions/leadForms", () => ({
  getLeadFormsOverview: () =>
    Promise.resolve({
      status: "success",
      data: {
        available: leadForms.available,
        forms: leadForms.list,
        rules: { autoMessageMaxAgeDays: 7, importMax: 5000 }
      }
    })
}));
vi.mock("@/stores/organizationStore", () => ({
  useOrganizationStore: (
    selector: (state: {
      activeOrganization: { _id: string; name: string; timezone: string };
    }) => unknown
  ) =>
    selector({
      activeOrganization: {
        _id: "org-1",
        name: "Linen House",
        timezone: "Asia/Kolkata"
      }
    })
}));

const { DripBuilder } = await import("@/components/drips/DripBuilder");
const { DripResults } = await import("@/components/drips/DripResults");
const { DripAudienceDialog, previewLines } = await import(
  "@/components/drips/DripAudienceDialog"
);
const { DripPeople } = await import("@/components/drips/DripPeople");
const { ContactDrips } = await import("@/components/drips/ContactDrips");
const { OffersStoppedControl } = await import(
  "@/components/subscribers/OffersStoppedControl"
);

const wrap = (ui: ReactNode) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
};

const savedDrip = (overrides: Partial<Drip> = {}): Drip => ({
  id: "drip-1",
  name: "Welcome series",
  status: "draft",
  pausedBy: null,
  pausedReason: null,
  pausedReasonText: null,
  phoneNumberId: "pn-1",
  steps: [],
  sendWindow: { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" },
  trigger: { type: "manual", tag: null },
  stopTags: [],
  onReply: "stop",
  stopOnReply: true,
  activatedAt: null,
  createdAt: "",
  updatedAt: "",
  contacts: { active: 0, completed: 0, stopped: 0, total: 0 },
  ...overrides
});

const chooseTemplate = async (button: HTMLElement, name: string) => {
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    await within(dialog).findByRole("option", { name: new RegExp(name) })
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};

/** Sending hours, what a reply does and the goal sit under More options. */
const openMore = () =>
  fireEvent.click(screen.getByRole("button", { name: /More options/ }));

afterEach(cleanup);
beforeEach(() => {
  serverDefaults.sendWindow = {
    startHour: 10,
    endHour: 20,
    timezone: "Asia/Kolkata"
  };
  createDrip.mockReset();
  updateDrip.mockReset();
  startDrip.mockReset();
  previewDripAudience.mockReset();
  listDripContacts.mockReset();
  listContactDrips.mockReset();
  removeDripContact.mockReset();
  addDripContacts.mockReset();
  updateSubscriber.mockReset();
  store.status = undefined;
  ads.list = [];
});

describe("DripBuilder", () => {
  it("starts with two messages on a timeline and says what's missing", async () => {
    wrap(<DripBuilder onSaved={vi.fn()} />);

    expect(screen.getByText("Someone joins the drip")).toBeTruthy();
    const timeline = screen.getByRole("list", {
      name: "Messages in this drip"
    });
    expect(within(timeline).getByText("Message 1")).toBeTruthy();
    expect(within(timeline).getByText("Message 2")).toBeTruthy();
    expect(screen.getByText("after the previous message")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Next: review and start/ })
    );
    expect(screen.getByText("Give the drip a name.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Welcome series" }
    });
    expect(screen.getByText("Message 1: Choose a template.")).toBeTruthy();
    expect(createDrip).not.toHaveBeenCalled();
  });

  it("creates the drip with each wait in minutes", async () => {
    const onSaved = vi.fn();
    createDrip.mockResolvedValue(savedDrip());
    wrap(<DripBuilder onSaved={onSaved} />);

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Welcome series" }
    });
    const [first, second] = screen.getAllByRole("button", {
      name: /Choose a template/
    });
    await chooseTemplate(first, "welcome_offer");
    await chooseTemplate(second, "order_tips");
    fireEvent.change(screen.getByLabelText("How long to wait"), {
      target: { value: "2" }
    });

    // An offer without a Stop promotions button; one offer, so no note.
    expect(
      screen.getByText(/This offer has no Stop promotions button/)
    ).toBeTruthy();
    expect(screen.queryByText(/less than a day after/)).toBeNull();
    // What happens: when each message goes out.
    const happens = screen.getByRole("region", { name: "What happens" });
    expect(within(happens).getByText(/If someone joins now/)).toBeTruthy();
    expect(within(happens).getByText(/right away/)).toBeTruthy();
    expect(within(happens).getByText(/2 days later/)).toBeTruthy();
    expect(
      within(happens).getByText(
        "They stop getting messages if they reply (you'll see them in Conversations) or turn off offers."
      )
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Next: review and start/ })
    );
    await waitFor(() => expect(createDrip).toHaveBeenCalledTimes(1));
    expect(createDrip.mock.calls[0][0]).toEqual({
      name: "Welcome series",
      phoneNumberId: "pn-1",
      steps: [
        {
          templateId: "meta-1",
          components: [
            {
              type: "body",
              parameters: [
                {
                  type: "text",
                  value: {
                    source: "subscriber_field",
                    path: "firstName",
                    fallback: "there"
                  }
                }
              ]
            }
          ],
          delayMinutes: 0
        },
        { templateId: "meta-2", components: [], delayMinutes: 2880 }
      ],
      sendWindow: { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" },
      trigger: { type: "manual" },
      stopTags: [],
      onReply: "stop"
    });
    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(savedDrip(), "next")
    );
  });

  it("sends a text header's value like a broadcast does", async () => {
    createDrip.mockResolvedValue(savedDrip());
    wrap(<DripBuilder onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Header drip" }
    });
    const [first, second] = screen.getAllByRole("button", {
      name: /Choose a template/
    });
    await chooseTemplate(first, "header_variable");
    await chooseTemplate(second, "order_tips");

    // An empty header value stops the save.
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(screen.getByText("Message 1: Fill in every blank.")).toBeTruthy();
    expect(createDrip).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText("Type the text"), {
      target: { value: "Priya" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(createDrip).toHaveBeenCalledTimes(1));
    expect(createDrip.mock.calls[0][0].steps[0]).toEqual({
      templateId: "meta-3",
      components: [
        {
          type: "header",
          parameters: [
            { type: "text", value: { source: "literal", text: "Priya" } }
          ]
        }
      ],
      delayMinutes: 0
    });
  });

  it("reads a saved text header's value back", async () => {
    const draft = savedDrip({
      steps: [
        {
          step: 1,
          templateId: "meta-3",
          templateName: "header_variable",
          templateLanguage: "en_US",
          templateCategory: "MARKETING",
          hasStopButton: false,
          components: [
            {
              type: "header",
              parameters: [
                { type: "text", value: { source: "literal", text: "Priya" } }
              ]
            }
          ],
          delayMinutes: 0
        }
      ]
    });
    wrap(<DripBuilder drip={draft} onSaved={vi.fn()} />);
    expect(
      (
        (await screen.findByPlaceholderText(
          "Type the text"
        )) as HTMLInputElement
      ).value
    ).toBe("Priya");
  });

  it("keeps a started drip's messages and number, and lets one be added", async () => {
    const started = savedDrip({
      status: "active",
      activatedAt: "2026-11-20T10:00:00.000Z",
      steps: [
        {
          step: 1,
          templateId: "meta-2",
          templateName: "order_tips",
          templateLanguage: "en_US",
          templateCategory: "UTILITY",
          hasStopButton: false,
          components: [],
          delayMinutes: 0
        },
        {
          step: 2,
          templateId: "meta-2",
          templateName: "order_tips",
          templateLanguage: "en_US",
          templateCategory: "UTILITY",
          hasStopButton: false,
          components: [],
          delayMinutes: 1440
        }
      ]
    });
    updateDrip.mockResolvedValue(started);
    wrap(<DripBuilder drip={started} onSaved={vi.fn()} />);

    expect(
      screen.getByText("The number can't change after the drip has started.")
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Remove message 1" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Remove message 2" })
    ).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: /Add another message/ })
    );
    expect(screen.getByText("Goes to people still in this drip.")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Remove message 3" })
    ).toBeTruthy();

    await screen.findAllByText("Order tips");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateDrip).toHaveBeenCalledTimes(1));
    const { payload } = updateDrip.mock.calls[0][0];
    expect(payload.phoneNumberId).toBeUndefined();
    // How people join can't change after the start.
    expect(payload.trigger).toBeUndefined();
    // The empty new message isn't sent; the saved ones are.
    expect(
      payload.steps.map((step: { delayMinutes: number }) => step.delayMinutes)
    ).toEqual([0, 1440]);
  });
});

describe("DripResults", () => {
  const report = (overrides: Partial<DripReport> = {}): DripReport => ({
    drip: savedDrip({
      status: "active",
      contacts: { active: 5, completed: 3, stopped: 2, total: 10 }
    }),
    stopReasons: [
      { reason: "replied", text: "Replied on WhatsApp.", count: 2 }
    ],
    waiting: { sending_hours: 4 },
    steps: [
      {
        step: 1,
        templateName: "welcome_offer",
        sent: 10,
        delivered: 9,
        read: 6,
        replied: 2,
        stoppedOffers: 0,
        notDelivered: 1,
        failed: 0,
        skipped: 0,
        retrying: 0
      }
    ],
    ...overrides
  });

  it("shows the counts and explains what didn't arrive on a tap", () => {
    wrap(<DripResults report={report()} onShowPeople={vi.fn()} />);
    expect(screen.getByText("Joined")).toBeTruthy();
    expect(screen.getByText(/Waiting for your sending hours/)).toBeTruthy();
    expect(screen.getByText("Didn't arrive")).toBeTruthy();
    expect(screen.queryByText("Delivered")).toBeNull();
    expect(screen.queryByText(/WhatsApp limits how many offers/)).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { expanded: false })[0]);
    // The table row (desktop) and the card (phone) both open.
    expect(
      screen.getAllByText(/1 not delivered: WhatsApp limits how many offers/)
        .length
    ).toBeGreaterThan(0);
  });

  it("opens the people who left for a reason", () => {
    const onShowPeople = vi.fn();
    wrap(<DripResults report={report()} onShowPeople={onShowPeople} />);
    fireEvent.click(
      screen.getByRole("button", { name: /Replied on WhatsApp/ })
    );
    expect(onShowPeople).toHaveBeenCalledWith("stopped_early", "replied");
  });
});

describe("audience preview lines", () => {
  it("leaves out the lines that are 0", () => {
    expect(
      previewLines({
        matched: 12,
        willJoin: 9,
        stoppedOffers: 1,
        usNumbers: 0,
        cantMessage: 2,
        warnings: []
      })
    ).toEqual([
      "1 person asked not to get offers, so they're left out.",
      "2 people can't be messaged (they opted out, have no WhatsApp number, or aren't on your broadcast list)."
    ]);
  });
});

describe("OffersStoppedControl", () => {
  it("shows why offers stopped and turns them back on", async () => {
    updateSubscriber.mockResolvedValue({
      status: "success",
      data: { subscriber: { offersStopped: false, offersStoppedReason: null } }
    });
    wrap(
      <OffersStoppedControl
        subscriberId="sub-1"
        initial={{ offersStopped: true, offersStoppedReason: "stop_button" }}
      />
    );
    expect(screen.getByText("Stopped offers")).toBeTruthy();
    expect(screen.getByText("Tapped Stop promotions")).toBeTruthy();
    expect(
      screen.getByText(
        "They'll still get order updates and replies. Saves straight away."
      )
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("switch", { name: "Offers (marketing messages)" })
    );
    await waitFor(() =>
      expect(updateSubscriber).toHaveBeenCalledWith({
        subscriberId: "sub-1",
        payload: { offersStopped: false }
      })
    );
    await waitFor(() =>
      expect(screen.queryByText("Stopped offers")).toBeNull()
    );
  });

  it("keeps the change when the dialog around it re-renders", async () => {
    updateSubscriber.mockResolvedValue({
      status: "success",
      data: {
        subscriber: { offersStopped: true, offersStoppedReason: "manual" }
      }
    });
    // Like the contact dialog: a new `initial` object on every render.
    function Dialog() {
      const [, setTyped] = useState("");
      return (
        <>
          <input aria-label="Name" onChange={(e) => setTyped(e.target.value)} />
          <OffersStoppedControl
            subscriberId="sub-1"
            initial={{ offersStopped: false, offersStoppedReason: null }}
          />
        </>
      );
    }
    wrap(<Dialog />);
    fireEvent.click(
      screen.getByRole("switch", { name: "Offers (marketing messages)" })
    );
    await screen.findByText("Marked by you");
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Priya" }
    });
    expect(screen.getByText("Marked by you")).toBeTruthy();
    expect(
      screen
        .getByRole("switch", { name: "Offers (marketing messages)" })
        .getAttribute("aria-checked")
    ).toBe("false");
  });
});

describe("automatic drips", () => {
  const tagDrip = (overrides: Partial<Drip> = {}) =>
    savedDrip({
      trigger: { type: "tag_added", tag: "Lead" },
      onReply: "pause",
      stopOnReply: false,
      ...overrides
    });
  const replySelect = () =>
    screen.getByRole("combobox", { name: "When they reply" });

  it("defaults the reply setting from Who gets it, until it's picked", async () => {
    wrap(<DripBuilder onSaved={vi.fn()} />);
    openMore();
    expect(replySelect().textContent).toBe(
      "Stop sending to them (recommended)"
    );

    fireEvent.click(screen.getByRole("radio", { name: /gets a tag/ }));
    expect(replySelect().textContent).toBe(
      "Wait until the chat is quiet for a day (recommended)"
    );
    expect(screen.getByText("Tag")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Lead nurture" }
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Next: review and start/ })
    );
    expect(
      screen.getAllByText("Choose the tag that starts the drip.").length
    ).toBeGreaterThan(0);
    expect(createDrip).not.toHaveBeenCalled();
  });

  it("saves a tag drip's trigger, goal and reply setting", async () => {
    const draft = tagDrip({ stopTags: ["Purchased"] });
    updateDrip.mockResolvedValue(draft);
    wrap(<DripBuilder drip={draft} onSaved={vi.fn()} />);

    expect(screen.getByText("Someone gets the tag “Lead”")).toBeTruthy();
    expect(
      screen.getByText(
        /waits while they chat · done early when they get “Purchased”/
      )
    ).toBeTruthy();
    openMore();
    expect(replySelect().textContent).toContain("Wait until the chat");

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(updateDrip).toHaveBeenCalledTimes(1));
    expect(updateDrip.mock.calls[0][0].payload).toMatchObject({
      trigger: { type: "tag_added", tag: "Lead" },
      stopTags: ["Purchased"],
      onReply: "pause"
    });
    expect(updateDrip.mock.calls[0][0].payload.stopOnReply).toBeUndefined();
  });

  it("shows how a started tag drip starts, without changing it", () => {
    wrap(
      <DripBuilder
        drip={tagDrip({
          status: "active",
          activatedAt: "2026-11-24T10:00:00.000Z"
        })}
        onSaved={vi.fn()}
      />
    );
    expect(
      screen.getByText("This can't change after the drip has started.")
    ).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /gets a tag/ })).toBeNull();
  });

  it("starts a tag drip with no audience, offering those who have the tag", async () => {
    previewDripAudience.mockResolvedValue({
      matched: 3,
      willJoin: 3,
      stoppedOffers: 0,
      usNumbers: 0,
      cantMessage: 0,
      warnings: []
    });
    startDrip.mockResolvedValue({
      drip: tagDrip({ status: "active" }),
      startAt: "2026-11-24T10:00:00.000Z"
    });
    wrap(
      <DripAudienceDialog
        drip={tagDrip()}
        mode="start"
        open
        onOpenChange={vi.fn()}
      />
    );

    const existing = await screen.findByText(
      "3 contacts already have this tag. Add them now too?"
    );
    expect(previewDripAudience).toHaveBeenCalledWith({
      dripId: "drip-1",
      audience: { mode: "tags", tags: ["Lead"], tagMatch: "any" }
    });
    expect(screen.queryByText("All contacts")).toBeNull();
    expect(screen.queryByText("Start now")).toBeNull();

    const start = screen.getByRole("button", { name: "Start drip" });
    expect(start.hasAttribute("disabled")).toBe(true);
    fireEvent.click(existing);
    fireEvent.click(
      screen.getByText(
        "People who join this drip have agreed to get WhatsApp messages from Linen House."
      )
    );
    fireEvent.click(start);
    await waitFor(() =>
      expect(startDrip).toHaveBeenCalledWith({
        dripId: "drip-1",
        payload: { consentConfirmed: true, includeExisting: true }
      })
    );
  });

  it("hides the offer when nobody has the tag yet", async () => {
    previewDripAudience.mockResolvedValue({
      matched: 0,
      willJoin: 0,
      stoppedOffers: 0,
      usNumbers: 0,
      cantMessage: 0,
      warnings: []
    });
    wrap(
      <DripAudienceDialog
        drip={tagDrip()}
        mode="start"
        open
        onOpenChange={vi.fn()}
      />
    );
    await waitFor(() => expect(previewDripAudience).toHaveBeenCalled());
    expect(screen.queryByText(/already have this tag/)).toBeNull();
    expect(screen.queryByText(/already has this tag/)).toBeNull();
  });

  it("reports how people joined and the goal", () => {
    wrap(
      <DripResults
        report={{
          drip: tagDrip({
            status: "active",
            stopTags: ["Purchased"],
            contacts: { active: 4, completed: 1, stopped: 3, total: 8 }
          }),
          stopReasons: [
            {
              reason: "goal_reached",
              text: "Reached the goal (got a goal tag).",
              count: 2
            }
          ],
          waiting: { chatting: 1 },
          joined: { total: 8, byHand: 3, byTag: 5 },
          goal: { reached: 2, rate: 25 },
          steps: []
        }}
        onShowPeople={vi.fn()}
      />
    );
    expect(screen.getByText("5 by tag, 3 added by you")).toBeTruthy();
    expect(screen.getByText("Reached the goal")).toBeTruthy();
    expect(screen.getByText("25% of everyone who joined")).toBeTruthy();
    expect(
      screen.getByText(/Waiting until their chat has been quiet/)
    ).toBeTruthy();
    // Reaching the goal isn't "stopped early".
    expect(screen.queryByText("Stopped early")).toBeNull();
    expect(screen.queryByText("Reached the goal (got a goal tag).")).toBeNull();
  });

  it("leaves Goal reached out when the drip has no goal tags", () => {
    wrap(
      <DripResults
        report={{
          drip: savedDrip({ status: "active" }),
          stopReasons: [],
          waiting: {},
          joined: { total: 4, byHand: 4, byTag: 0 },
          goal: { reached: 0, rate: 0 },
          steps: []
        }}
        onShowPeople={vi.fn()}
      />
    );
    expect(screen.queryByText("Reached the goal")).toBeNull();
    expect(screen.getByText("Everyone who has joined so far")).toBeTruthy();
  });

  it("marks people who joined again", async () => {
    listDripContacts.mockResolvedValue({
      contacts: [
        {
          id: "row-1",
          contact: { id: "c1", name: "Priya", phone: "+91 98765 43210" },
          status: "active",
          round: 2,
          joinedBy: "tag",
          nextStep: 1,
          nextRunAt: null,
          waitingReason: null,
          stepsSent: 0,
          stopReason: null,
          stopReasonText: null,
          enrolledAt: "2026-11-24T10:00:00.000Z",
          lastSentAt: null,
          completedAt: null,
          stoppedAt: null
        }
      ],
      pagination: { page: 1, limit: 50, total: 1, pages: 1 }
    });
    wrap(
      <DripPeople
        drip={tagDrip({ status: "active" })}
        status="active"
        stopReason=""
        stopReasons={[]}
        onFilterChange={vi.fn()}
      />
    );
    const second = await screen.findByText("2nd time");
    expect(second.getAttribute("title")).toBe(
      "Automatic drips let people join again 30 days after they finish. People you removed never rejoin."
    );
  });
});

describe("ContactDrips", () => {
  const row = (overrides: Record<string, unknown>) => ({
    id: "row",
    drip: { id: "drip-1", name: "Welcome series", status: "active", steps: 3 },
    status: "active",
    round: 1,
    nextStep: 2,
    nextRunAt: null,
    waitingReason: null,
    stepsSent: 1,
    stopReasonText: null,
    enrolledAt: "2026-11-20T10:00:00.000Z",
    endedAt: null,
    ...overrides
  });

  it("lists drips in progress with Remove, then the last ones left", async () => {
    listContactDrips.mockResolvedValue([
      row({ id: "a" }),
      row({
        id: "b",
        drip: { id: "drip-2", name: "Old offer", status: "archived", steps: 2 },
        status: "completed",
        endedAt: "2026-11-10T10:00:00.000Z"
      }),
      row({
        id: "c",
        drip: {
          id: "drip-3",
          name: "Lead nurture",
          status: "active",
          steps: 2
        },
        status: "stopped",
        stopReasonText: "Replied on WhatsApp.",
        endedAt: "2026-11-22T10:00:00.000Z"
      })
    ]);
    removeDripContact.mockResolvedValue(undefined);
    wrap(<ContactDrips subscriberId="sub-1" />);

    expect(await screen.findByText(/Message 2 of 3/)).toBeTruthy();
    // Ended drips fold into one line, opened on a tap.
    const earlier = screen.getByRole("button", { name: /2 earlier drips/ });
    expect(earlier.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(earlier);
    const items = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    // The most recent ending first, whatever its kind; the reason on hover.
    expect(items[0]).toBe("Lead nurtureStopped · 22 Nov");
    expect(items[1]).toBe("Old offerFinished · 10 Nov");
    expect(screen.getAllByRole("listitem")[0].getAttribute("title")).toBe(
      "Replied on WhatsApp."
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(
      await screen.findByText(
        "They won't get more messages from this drip, and won't join it again."
      )
    ).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(removeDripContact).toHaveBeenCalledWith({
        dripId: "drip-1",
        contactRowId: "a"
      })
    );
  });

  it("shows nothing when the contact has no drips", async () => {
    listContactDrips.mockResolvedValue([]);
    const { container } = wrap(<ContactDrips subscriberId="sub-1" />);
    await waitFor(() => expect(listContactDrips).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});

describe("more ways to start (phase 2)", () => {
  const nameIt = () =>
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Ad follow-up" }
    });
  const saveDraft = () =>
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  const replySelect = () =>
    screen.getByRole("combobox", { name: "When they reply" });

  it("offers orders only with a connected store", () => {
    wrap(<DripBuilder onSaved={vi.fn()} />);
    openMore();
    expect(screen.queryByRole("radio", { name: /places an order/ })).toBeNull();
    expect(
      screen.queryByText("Done early when they place an order")
    ).toBeNull();
    cleanup();

    store.status = "needs_attention";
    wrap(<DripBuilder onSaved={vi.fn()} />);
    openMore();
    expect(
      screen.getByText("Done early when they place an order")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /places an order/ }));
    // A drip that starts with an order can't also stop on one.
    expect(
      screen.queryByText("Done early when they place an order")
    ).toBeNull();
  });

  it("starts from any ad by default and waits for a quiet chat", async () => {
    ads.list = [{ sourceId: "ad-1", label: "Diwali sale" }];
    createDrip.mockResolvedValue(savedDrip());
    wrap(<DripBuilder onSaved={vi.fn()} />);
    nameIt();
    fireEvent.click(
      screen.getByRole("radio", { name: /messages you from an ad/ })
    );
    expect(
      screen.getByRole("radio", { name: "Any ad" }).getAttribute("aria-checked")
    ).toBe("true");
    openMore();
    expect(replySelect().textContent).toContain("Wait until the chat");
    expect(
      screen.getByText(
        "Your first message goes once the chat has been quiet for a day."
      )
    ).toBeTruthy();
    expect(
      within(
        screen.getByRole("list", { name: "Messages in this drip" })
      ).getByText("Someone messages you from an ad")
    ).toBeTruthy();

    saveDraft();
    await waitFor(() => expect(createDrip).toHaveBeenCalledTimes(1));
    expect(createDrip.mock.calls[0][0]).toMatchObject({
      trigger: { type: "ad_lead", adSourceIds: [] },
      onReply: "pause"
    });
    expect(createDrip.mock.calls[0][0].stopOnOrder).toBeUndefined();
  });

  it("asks for an ad when 'These ads' has none", async () => {
    ads.list = [{ sourceId: "ad-1", label: "Diwali sale" }];
    wrap(<DripBuilder onSaved={vi.fn()} />);
    nameIt();
    fireEvent.click(
      screen.getByRole("radio", { name: /messages you from an ad/ })
    );
    const these = await screen.findByRole("radio", { name: "These ads" });
    await waitFor(() => expect(these.hasAttribute("disabled")).toBe(false));
    fireEvent.click(these);
    saveDraft();
    expect(
      screen.getAllByText("Choose at least one ad.").length
    ).toBeGreaterThan(0);
    expect(createDrip).not.toHaveBeenCalled();
  });

  it("offers lead forms only once they're switched on", async () => {
    wrap(<DripBuilder onSaved={vi.fn()} />);
    expect(
      screen.queryByRole("radio", { name: /fills a lead form/ })
    ).toBeNull();
    cleanup();

    // The app has its config id, but the server hasn't opened them here.
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "123");
    leadForms.available = false;
    wrap(<DripBuilder onSaved={vi.fn()} />);
    expect(
      await screen.findByRole("radio", { name: /messages you from an ad/ })
    ).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(
      screen.queryByRole("radio", { name: /fills a lead form/ })
    ).toBeNull();
    cleanup();

    leadForms.available = true;
    leadForms.list = [{ formId: "9", name: "Spring offer", missing: false }];
    createDrip.mockResolvedValue(savedDrip());
    wrap(<DripBuilder onSaved={vi.fn()} />);
    nameIt();
    fireEvent.click(
      await screen.findByRole("radio", { name: /fills a lead form/ })
    );
    expect(
      screen.getByText(
        "Only leads from the last 7 days. Past leads you import don't join."
      )
    ).toBeTruthy();
    saveDraft();
    await waitFor(() => expect(createDrip).toHaveBeenCalledTimes(1));
    expect(createDrip.mock.calls[0][0]).toMatchObject({
      trigger: { type: "lead_form", leadFormIds: [] }
    });
    vi.unstubAllEnvs();
    leadForms.list = [];
  });

  it("opens on a form chosen elsewhere", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "123");
    leadForms.list = [{ formId: "9", name: "Spring offer", missing: false }];
    createDrip.mockResolvedValue(savedDrip());
    wrap(
      <DripBuilder
        onSaved={vi.fn()}
        startWith={{ type: "lead_form", leadFormIds: ["9"] }}
      />
    );
    nameIt();
    expect(
      screen
        .getByRole("radio", { name: "These forms" })
        .getAttribute("aria-checked")
    ).toBe("true");
    saveDraft();
    await waitFor(() => expect(createDrip).toHaveBeenCalledTimes(1));
    expect(createDrip.mock.calls[0][0]).toMatchObject({
      trigger: { type: "lead_form", leadFormIds: ["9"] }
    });
    vi.unstubAllEnvs();
    leadForms.list = [];
  });

  it("says there are no ads yet and keeps Any ad", async () => {
    wrap(<DripBuilder onSaved={vi.fn()} />);
    fireEvent.click(
      screen.getByRole("radio", { name: /messages you from an ad/ })
    );
    expect(
      await screen.findByText(
        "No ads yet. People who message you from a Meta ad will appear here."
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("radio", { name: "These ads" }).hasAttribute("disabled")
    ).toBe(true);
  });

  it("saves a first-message drip and the order goal", async () => {
    store.status = "connected";
    createDrip.mockResolvedValue(savedDrip());
    wrap(<DripBuilder onSaved={vi.fn()} />);
    nameIt();
    fireEvent.click(
      screen.getByRole("radio", { name: /messages you for the first time/ })
    );
    openMore();
    fireEvent.click(screen.getByText("Done early when they place an order"));
    saveDraft();
    await waitFor(() => expect(createDrip).toHaveBeenCalledTimes(1));
    expect(createDrip.mock.calls[0][0]).toMatchObject({
      trigger: { type: "first_message" },
      stopOnOrder: true,
      onReply: "pause"
    });
  });

  it("shows a started ad drip's ads read-only", async () => {
    ads.list = [{ sourceId: "ad-1", label: "Diwali sale" }];
    wrap(
      <DripBuilder
        drip={savedDrip({
          status: "active",
          activatedAt: "2026-11-25T10:00:00.000Z",
          trigger: { type: "ad_lead", tag: null, adSourceIds: ["ad-1"] },
          onReply: "pause"
        })}
        onSaved={vi.fn()}
      />
    );
    expect(await screen.findByText("Diwali sale")).toBeTruthy();
    expect(
      screen.getByText("This can't change after the drip has started.")
    ).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Any ad" })).toBeNull();
  });

  it("starts an ad drip with only the consent tick", async () => {
    startDrip.mockResolvedValue({
      drip: savedDrip({ status: "active" }),
      startAt: "2026-11-25T10:00:00.000Z"
    });
    wrap(
      <DripAudienceDialog
        drip={savedDrip({
          trigger: { type: "ad_lead", tag: null, adSourceIds: [] },
          onReply: "pause"
        })}
        mode="start"
        open
        onOpenChange={vi.fn()}
      />
    );
    expect(
      screen.getByText(
        "From now on, anyone who messages you from one of your ads joins on their own."
      )
    ).toBeTruthy();
    expect(screen.queryByText("All contacts")).toBeNull();
    expect(screen.queryByText(/already have this tag/)).toBeNull();
    fireEvent.click(
      screen.getByText(
        "People who join this drip have agreed to get WhatsApp messages from Linen House."
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Start drip" }));
    await waitFor(() =>
      expect(startDrip).toHaveBeenCalledWith({
        dripId: "drip-1",
        payload: { consentConfirmed: true }
      })
    );
    expect(previewDripAudience).not.toHaveBeenCalled();
  });

  const report = (overrides: Partial<DripReport> = {}): DripReport => ({
    drip: savedDrip({
      status: "active",
      trigger: { type: "first_message", tag: null },
      onReply: "pause",
      contacts: { active: 6, completed: 2, stopped: 4, total: 12 }
    }),
    stopReasons: [],
    waiting: {},
    joined: { total: 12, byHand: 0, automatic: 12, byTag: 0 },
    goal: { reached: 3, rate: 25, byTag: 1, byOrder: 2 },
    revenue: {
      orders: 3,
      totals: [{ currency: "INR", amount: "12450.00" }],
      windowDays: 7
    },
    steps: [],
    ...overrides
  });

  it("reports automatic joins, both goals and store sales", () => {
    wrap(
      <DripResults
        report={report({
          drip: {
            ...report().drip,
            stopTags: ["Purchased"],
            stopOnOrder: true
          }
        })}
        onShowPeople={vi.fn()}
      />
    );
    expect(screen.getByText("12 automatically")).toBeTruthy();
    expect(screen.getByText("Reached the goal")).toBeTruthy();
    expect(screen.getByText("2 by ordering")).toBeTruthy();
    expect(screen.getByText("Store sales")).toBeTruthy();
    expect(screen.getByText("3 orders · ₹12,450.00")).toBeTruthy();
    expect(
      screen.getByText(
        "Orders people placed after getting this drip, up to 7 days after they left it. Cancelled orders don't count."
      )
    ).toBeTruthy();
  });

  it("shows the goal for an order goal alone, and 'No orders yet'", () => {
    const onShowPeople = vi.fn();
    wrap(
      <DripResults
        report={report({
          drip: { ...report().drip, stopOnOrder: true },
          revenue: { orders: 0, totals: [], windowDays: 7 }
        })}
        onShowPeople={onShowPeople}
      />
    );
    expect(screen.queryByText("2 by ordering")).toBeNull();
    expect(screen.getByText("No orders yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Reached the goal/ }));
    expect(onShowPeople).toHaveBeenCalledWith("goal");
  });

  it("leaves Store sales out without a store", () => {
    wrap(
      <DripResults report={report({ revenue: null })} onShowPeople={vi.fn()} />
    );
    expect(screen.queryByText("Store sales")).toBeNull();
    expect(screen.queryByText("Reached the goal")).toBeNull();
  });

  it("labels how each person joined an automatic drip", async () => {
    const row = {
      id: "row-1",
      contact: { id: "c1", name: "Priya", phone: "+91 98765 43210" },
      status: "active",
      round: 1,
      joinedBy: "ad",
      nextStep: 1,
      nextRunAt: null,
      waitingReason: "chatting",
      stepsSent: 0,
      stopReason: null,
      stopReasonText: null,
      enrolledAt: "2026-11-25T10:00:00.000Z",
      lastSentAt: null,
      completedAt: null,
      stoppedAt: null
    };
    listDripContacts.mockResolvedValue({
      contacts: [row],
      pagination: { page: 1, limit: 50, total: 1, pages: 1 }
    });
    wrap(
      <DripPeople
        drip={savedDrip({
          status: "active",
          trigger: { type: "ad_lead", tag: null, adSourceIds: [] }
        })}
        status="active"
        stopReason=""
        stopReasons={[]}
        onFilterChange={vi.fn()}
      />
    );
    expect(await screen.findByText("From an ad")).toBeTruthy();
    expect(
      screen.getByText("Waiting until their chat has been quiet for a day.")
    ).toBeTruthy();
    cleanup();

    // Drips you fill: everyone was added by you, so no label.
    wrap(
      <DripPeople
        drip={savedDrip({ status: "active" })}
        status="active"
        stopReason=""
        stopReasons={[]}
        onFilterChange={vi.fn()}
      />
    );
    await screen.findByText("Priya");
    expect(screen.queryByText("From an ad")).toBeNull();
  });
});

describe("drips page redesign (8 Dec)", () => {
  const person = (overrides: Record<string, unknown> = {}) => ({
    id: "row-1",
    contact: { id: "c1", name: "Emma Brown", phone: "+44 7700 900123" },
    status: "active",
    round: 1,
    joinedBy: "hand",
    paused: false,
    nextStep: 2,
    nextRunAt: "2026-12-10T04:30:00.000Z",
    waitingReason: null,
    waitingReasonText: null,
    latestMessage: { step: 1, status: "read" },
    stepsSent: 1,
    stopReason: null,
    stopReasonText: null,
    enrolledAt: "2026-12-08T10:00:00.000Z",
    lastSentAt: null,
    completedAt: null,
    stoppedAt: null,
    ...overrides
  });
  const running = () =>
    savedDrip({
      status: "active",
      steps: [
        {
          step: 1,
          templateId: "meta-2",
          templateName: "order_tips",
          templateLanguage: "en_US",
          templateCategory: "UTILITY",
          hasStopButton: false,
          components: [],
          delayMinutes: 0
        },
        {
          step: 2,
          templateId: "meta-2",
          templateName: "order_tips",
          templateLanguage: "en_US",
          templateCategory: "UTILITY",
          hasStopButton: false,
          components: [],
          delayMinutes: 2880
        }
      ]
    });

  it("asks for the consent tick before adding people, and sends it", async () => {
    previewDripAudience.mockResolvedValue({
      matched: 30,
      willJoin: 27,
      stoppedOffers: 1,
      usNumbers: 0,
      cantMessage: 2,
      warnings: []
    });
    addDripContacts.mockResolvedValue(running());
    wrap(
      <DripAudienceDialog
        drip={running()}
        mode="add"
        open
        onOpenChange={vi.fn()}
      />
    );
    expect(await screen.findByText(/people will join this drip/)).toBeTruthy();
    // Who's left out, only on a tap.
    expect(screen.queryByText(/asked not to get offers/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /3 left out, why/ }));
    expect(screen.getByText(/asked not to get offers/)).toBeTruthy();

    const add = screen.getByRole("button", { name: "Add people" });
    expect(add.hasAttribute("disabled")).toBe(true);
    fireEvent.click(
      screen.getByText(
        "These people agreed to get WhatsApp messages from Linen House"
      )
    );
    expect(add.hasAttribute("disabled")).toBe(false);
    fireEvent.click(add);
    await waitFor(() => expect(addDripContacts).toHaveBeenCalled());
  });

  it("shows the review of what people get before starting", async () => {
    previewDripAudience.mockResolvedValue({
      matched: 3,
      willJoin: 3,
      stoppedOffers: 0,
      usNumbers: 0,
      cantMessage: 0,
      warnings: []
    });
    wrap(
      <DripAudienceDialog
        drip={savedDrip({ steps: running().steps })}
        mode="start"
        open
        onOpenChange={vi.fn()}
      />
    );
    expect(screen.getByText("Review and start")).toBeTruthy();
    expect(
      screen.getByText("2 messages over 2 days · 10 am – 8 pm, India time")
    ).toBeTruthy();
    expect(screen.getByText("Message 2: 2 days later")).toBeTruthy();
    expect(screen.getByText(/Times are India time\./)).toBeTruthy();
  });

  it("shows when each person gets their next message, or that it's held", async () => {
    listDripContacts.mockResolvedValue({
      contacts: [
        person(),
        person({
          id: "row-2",
          contact: { id: "c2", name: "Arjun Mehta", phone: null },
          paused: true,
          nextRunAt: null,
          latestMessage: { step: 2, status: "waiting" },
          nextStep: 2
        }),
        person({
          id: "row-3",
          contact: { id: "c3", name: "Sophie Turner", phone: null },
          waitingReason: "once_a_day",
          waitingReasonText:
            "Waiting a day after their last offer (one offer a day)."
        })
      ],
      pagination: { page: 1, limit: 50, total: 3, pages: 1 }
    });
    wrap(
      <DripPeople
        drip={running()}
        status="active"
        stopReason=""
        stopReasons={[]}
        onFilterChange={vi.fn()}
      />
    );
    expect(
      await screen.findAllByText("Next: message 2, Thu 10 Dec, 10 am")
    ).toHaveLength(2);
    expect(screen.getByText("Times are India time.")).toBeTruthy();
    expect(screen.getByText("Paused before message 2")).toBeTruthy();
    expect(
      screen.getByText("Message 2 goes out once the drip is fixed")
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Waiting a day after their last offer (one offer a day)."
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Emma Brown" }).getAttribute("href")
    ).toBe("/conversations?contact=c1");
    // Remove sits in a menu, not on every row.
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("shows where people are now, and keeps the goal out of Stopped early", () => {
    wrap(
      <DripResults
        report={{
          drip: running(),
          stopReasons: [
            {
              reason: "goal_reached",
              text: "Reached the goal (got a goal tag).",
              isGoal: true,
              count: 3
            },
            {
              reason: "replied",
              text: "Replied on WhatsApp.",
              isGoal: false,
              count: 2
            }
          ],
          waiting: {},
          waitingByStep: [
            { step: 1, count: 0, nextAt: null },
            { step: 2, count: 7, nextAt: "2026-12-10T04:30:00.000Z" }
          ],
          steps: []
        }}
        onShowPeople={vi.fn()}
      />
    );
    expect(screen.getByText("Where people are now")).toBeTruthy();
    expect(screen.getByText(/waiting for message 2/)).toBeTruthy();
    expect(screen.queryByText(/waiting for message 1/)).toBeNull();
    expect(screen.getByText("First one Thu 10 Dec, 10 am")).toBeTruthy();
    expect(screen.getByText("Stopped early")).toBeTruthy();
    expect(screen.getByText("Replied on WhatsApp.")).toBeTruthy();
    expect(screen.queryByText("Reached the goal (got a goal tag).")).toBeNull();
  });

  it("says a drip is paused in the contact panel, not a time", async () => {
    listContactDrips.mockResolvedValue([
      {
        id: "a",
        drip: { id: "d1", name: "Winter sale", status: "paused", steps: 3 },
        status: "active",
        paused: true,
        round: 1,
        nextStep: 2,
        nextRunAt: null,
        waitingReason: null,
        waitingReasonText: null,
        stepsSent: 1,
        stopReasonText: null,
        enrolledAt: "2026-12-01T10:00:00.000Z",
        endedAt: null
      }
    ]);
    wrap(<ContactDrips subscriberId="sub-1" />);
    expect(await screen.findByText(/Message 2 of 3 · Paused/)).toBeTruthy();
  });

  it("starts a new drip from the server's defaults, with plain blanks", async () => {
    wrap(<DripBuilder onSaved={vi.fn()} />);
    expect(
      await screen.findByText(
        "10 am – 8 pm, India time · stops when they reply · no goal"
      )
    ).toBeTruthy();
    const [first] = screen.getAllByRole("button", {
      name: /Choose a template/
    });
    await chooseTemplate(first, "welcome_offer");
    expect(screen.getByText("Blank 1")).toBeTruthy();
    expect(screen.queryByText("{{1}}")).toBeNull();
    expect(screen.getByText("Offer")).toBeTruthy();
    // The message is shown as people read it.
    expect(screen.getAllByText(/10% off today/).length).toBeGreaterThan(0);
  });
});

describe("optional sending hours (18 Dec)", () => {
  const hoursSwitch = () =>
    screen.getByRole("switch", { name: "Only send during these hours" });

  it("starts a new drip with no hours when the server says any time, and suggests 10 am – 8 pm when turned on", async () => {
    serverDefaults.sendWindow = {
      startHour: 0,
      endHour: 24,
      timezone: "Asia/Kolkata"
    };
    wrap(<DripBuilder onSaved={vi.fn()} />);
    expect(
      await screen.findByText("Any time · stops when they reply · no goal")
    ).toBeTruthy();
    openMore();
    expect(hoursSwitch().getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByLabelText("Start of sending hours")).toBeNull();
    expect(screen.queryByText("Time zone")).toBeNull();
    expect(screen.queryByText(/could arrive at night/)).toBeNull();

    fireEvent.click(hoursSwitch());
    expect(
      screen.getByLabelText("Start of sending hours").textContent
    ).toContain("10:00");
    expect(screen.getByLabelText("End of sending hours").textContent).toContain(
      "20:00"
    );
    expect(screen.getByText("Time zone")).toBeTruthy();
    expect(
      screen.getByText(
        "10 am – 8 pm, India time · stops when they reply · no goal"
      )
    ).toBeTruthy();
  });

  it("shows a saved drip's hours, and sends 0–24 when they're turned off", async () => {
    const draft = savedDrip();
    updateDrip.mockResolvedValue(draft);
    wrap(<DripBuilder drip={draft} onSaved={vi.fn()} />);
    openMore();
    expect(hoursSwitch().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(hoursSwitch());
    expect(screen.queryByLabelText("Start of sending hours")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(updateDrip).toHaveBeenCalledTimes(1));
    expect(updateDrip.mock.calls[0][0].payload.sendWindow).toEqual({
      startHour: 0,
      endHour: 24,
      timezone: "Asia/Kolkata"
    });
  });

  it("keeps a saved any-time drip off", () => {
    wrap(
      <DripBuilder
        drip={savedDrip({
          sendWindow: { startHour: 0, endHour: 24, timezone: "Asia/Kolkata" }
        })}
        onSaved={vi.fn()}
      />
    );
    expect(screen.getByText(/^Any time · /)).toBeTruthy();
    openMore();
    expect(hoursSwitch().getAttribute("aria-checked")).toBe("false");
  });
});

describe("drip people search and the contact panel's zone", () => {
  it("searches people by name or number", async () => {
    listDripContacts.mockResolvedValue({
      contacts: [],
      pagination: { page: 1, limit: 50, total: 0, pages: 0 }
    });
    wrap(
      <DripPeople
        drip={savedDrip({ status: "active" })}
        status="active"
        stopReason=""
        stopReasons={[]}
        onFilterChange={vi.fn()}
      />
    );
    await waitFor(() => expect(listDripContacts).toHaveBeenCalled());
    expect(listDripContacts.mock.calls[0][1].q).toBeUndefined();
    fireEvent.change(screen.getByLabelText("Search people in this drip"), {
      target: { value: " Emma " }
    });
    await waitFor(() =>
      expect(listDripContacts).toHaveBeenLastCalledWith(
        "drip-1",
        expect.objectContaining({ q: "Emma", status: "active", page: 1 })
      )
    );
    expect(await screen.findByText("Nobody here matches “Emma”.")).toBeTruthy();
  });

  it("shows the next message in the drip's time zone", async () => {
    listContactDrips.mockResolvedValue([
      {
        id: "a",
        drip: {
          id: "d1",
          name: "Linen Shirt follow-up",
          status: "active",
          steps: 3,
          timezone: "Asia/Kolkata"
        },
        status: "active",
        paused: false,
        round: 1,
        nextStep: 2,
        nextRunAt: "2026-12-10T04:30:00.000Z",
        waitingReason: null,
        waitingReasonText: null,
        stepsSent: 1,
        stopReasonText: null,
        enrolledAt: "2026-12-08T10:00:00.000Z",
        endedAt: null
      }
    ]);
    wrap(<ContactDrips subscriberId="sub-1" />);
    expect(
      await screen.findByText(/Message 2 of 3 · Thu 10 Dec, 10 am/)
    ).toBeTruthy();
  });
});

describe("drip people: reached the goal apart from stopped early", () => {
  const stopped = (overrides: Record<string, unknown> = {}) => ({
    id: "row-1",
    contact: { id: "c1", name: "Emma Brown", phone: null },
    status: "stopped",
    round: 1,
    nextStep: null,
    nextRunAt: null,
    waitingReason: null,
    stepsSent: 1,
    stopReason: "replied",
    stopReasonText: "Replied on WhatsApp.",
    enrolledAt: "2026-12-08T10:00:00.000Z",
    lastSentAt: null,
    completedAt: null,
    stoppedAt: "2026-12-08T12:00:00.000Z",
    ...overrides
  });
  const reasons = [
    {
      reason: "goal_reached",
      text: "Reached the goal (got a goal tag).",
      isGoal: true,
      count: 4
    },
    { reason: "replied", text: "Replied on WhatsApp.", count: 3 },
    { reason: "opted_out", text: "Turned off offers.", count: 1 }
  ];
  const page = (contacts: unknown[]) => ({
    contacts,
    pagination: { page: 1, limit: 50, total: contacts.length, pages: 1 },
    counts: { active: 12, completed: 5, goal: 4, stoppedEarly: 4 }
  });

  it("gives the goal its own tab, with people per tab", async () => {
    listDripContacts.mockResolvedValue(page([]));
    const onFilterChange = vi.fn();
    wrap(
      <DripPeople
        drip={savedDrip({ status: "active", stopTags: ["Customer"] })}
        status="active"
        stopReason=""
        stopReasons={reasons}
        onFilterChange={onFilterChange}
      />
    );
    expect(
      await screen.findByRole("button", { name: /^In progress\s*12$/ })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Finished\s*5$/ })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Stopped early\s*4$/ })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /^Reached the goal\s*4$/ })
    );
    expect(onFilterChange).toHaveBeenCalledWith("goal", "");
  });

  it("asks the server for one half of stopped, with a reason from that half", async () => {
    listDripContacts.mockResolvedValue(page([stopped()]));
    wrap(
      <DripPeople
        drip={savedDrip({ status: "active", stopTags: ["Customer"] })}
        status="stopped_early"
        stopReason="replied"
        stopReasons={reasons}
        onFilterChange={vi.fn()}
      />
    );
    await waitFor(() =>
      expect(listDripContacts).toHaveBeenLastCalledWith(
        "drip-1",
        expect.objectContaining({
          status: "stopped_early",
          stopReason: "replied"
        })
      )
    );
    expect(await screen.findByText("Replied on WhatsApp. (3)")).toBeTruthy();
    // The goal's reason never shows under Stopped early.
    expect(
      screen.queryByText(/Reached the goal \(got a goal tag\)\. \(4\)/)
    ).toBeNull();
  });

  it("has no goal tab or reason choice when there's nothing to choose", async () => {
    listDripContacts.mockResolvedValue({
      contacts: [],
      pagination: { page: 1, limit: 50, total: 0, pages: 0 }
    });
    wrap(
      <DripPeople
        drip={savedDrip({ status: "active" })}
        status="stopped_early"
        stopReason=""
        stopReasons={[
          { reason: "replied", text: "Replied on WhatsApp.", count: 2 }
        ]}
        onFilterChange={vi.fn()}
      />
    );
    expect(await screen.findByText("Nobody has stopped early.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Reached the goal/ })
    ).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(listDripContacts.mock.calls[0][1]).toEqual(
      expect.objectContaining({ status: "stopped_early" })
    );
    expect(listDripContacts.mock.calls[0][1].stopReason).toBeUndefined();
  });

  it("says when nobody has reached the goal yet", async () => {
    listDripContacts.mockResolvedValue({
      contacts: [],
      pagination: { page: 1, limit: 50, total: 0, pages: 0 }
    });
    wrap(
      <DripPeople
        drip={savedDrip({ status: "active", stopOnOrder: true })}
        status="goal"
        stopReason=""
        stopReasons={[]}
        onFilterChange={vi.fn()}
      />
    );
    expect(
      await screen.findByText("Nobody has reached the goal yet.")
    ).toBeTruthy();
  });
});

describe("template health on drip messages (safe sending 1)", () => {
  const LOW = "Some people are blocking or reporting this. Meta may pause it.";
  const PAUSED =
    "Paused by Meta because many people blocked or reported it. It comes back on its own.";
  const saved = (templateId: string, step: number) => ({
    step,
    templateId,
    templateName: templateId,
    templateLanguage: "en_US",
    templateCategory: "UTILITY" as const,
    hasStopButton: false,
    components: [],
    delayMinutes: step === 1 ? 0 : 1440
  });

  it("says when people block a message's template, and when it's paused", async () => {
    TEMPLATES[1].health = {
      state: "low",
      score: "YELLOW",
      text: LOW,
      pausedUntil: null
    };
    TEMPLATES.push(
      template({
        templateId: "meta-9",
        name: "paused_tips",
        category: "UTILITY",
        status: "PAUSED",
        health: {
          state: "paused",
          score: "RED",
          text: PAUSED,
          pausedUntil: null
        }
      })
    );
    try {
      wrap(
        <DripBuilder
          drip={savedDrip({ steps: [saved("meta-2", 1), saved("meta-9", 2)] })}
          onSaved={vi.fn()}
        />
      );
      expect(await screen.findByText(LOW)).toBeTruthy();
      expect(screen.getByText(PAUSED)).toBeTruthy();
      expect(screen.queryByText(/can't be used any more/)).toBeNull();
    } finally {
      TEMPLATES.pop();
      delete TEMPLATES[1].health;
    }
  });
});
