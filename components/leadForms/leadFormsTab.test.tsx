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

// Meta Ads → Lead forms.

const member = vi.hoisted(() => ({ isOwnerOrAdmin: true }));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    isOwnerOrAdmin: member.isOwnerOrAdmin,
    can: () => true,
    isLoading: false
  })
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => (
    <a href="https://whatching.test/plans">{children}</a>
  )
}));
const api = vi.hoisted(() => ({
  getLeadFormsOverview: vi.fn(),
  listLeads: vi.fn(),
  getContactLeads: vi.fn(),
  connectLeadForms: vi.fn(),
  connectLeadPages: vi.fn(),
  disconnectLeadPage: vi.fn(),
  refreshLeadForms: vi.fn(),
  importPastLeads: vi.fn(),
  addWaitingLeads: vi.fn(),
  setLeadFormWelcome: vi.fn(),
  removeLeadFormWelcome: vi.fn()
}));
vi.mock("@/client-api/functions/leadForms", () => api);

// The welcome message's dialog: approved templates and the number in use.
const NUMBER = {
  phoneNumberId: "pn-1",
  wabaId: "waba-1",
  displayPhoneNumber: "+44 7700 900100",
  status: "active",
  connectionStatus: "ready"
};
vi.mock("@/components/whatsapp/WhatsAppNumberSwitcher", () => ({
  isUsableWhatsAppNumber: () => true,
  useWhatsAppNumberContext: () => ({
    numbers: [NUMBER],
    effectiveNumber: NUMBER
  })
}));
const templateOf = (templateId: string, name: string, category: string) => ({
  _id: templateId,
  templateId,
  orgId: "org",
  name,
  language: "en_US",
  category,
  status: "APPROVED",
  components: [{ type: "BODY", text: `Hello from ${name}` }],
  wabaId: "waba-1",
  createdAt: "",
  updatedAt: ""
});
vi.mock("@/client-api/functions/templates", () => ({
  getAllTemplates: () =>
    Promise.resolve({
      status: "success",
      data: {
        templates: [
          templateOf("t1", "spring_hello", "MARKETING"),
          templateOf("t2", "thanks_for_asking", "UTILITY"),
          templateOf("t3", "login_code", "AUTHENTICATION")
        ]
      }
    })
}));
const drips = vi.hoisted(() => ({ getDrip: vi.fn() }));
vi.mock("@/client-api/functions/drips", () => drips);

const { LeadFormsTab } = await import("@/components/leadForms/LeadFormsTab");
const { useLeadFormsAvailable } = await import("@/hooks/useLeadFormsAccess");
const { useOrganizationStore } = await import("@/stores/organizationStore");

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;

const openMenu = async (label: string) => {
  fireEvent.pointerDown(await screen.findByRole("button", { name: label }), {
    button: 0,
    ctrlKey: false
  });
  return screen.findByRole("menu");
};

const overview = (changes: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    available: true,
    allowed: true,
    pages: [
      {
        pageId: "1",
        name: "Emma's Linen House",
        status: "connected",
        problemText: null,
        connectedAt: "2026-12-10T10:00:00Z",
        lastLeadAt: null
      }
    ],
    forms: [
      {
        formId: "9",
        pageId: "1",
        name: "Spring offer",
        metaStatus: "ACTIVE",
        leadCount: 3,
        lastLeadAt: null,
        missing: false,
        tag: "Lead: Spring offer",
        drips: []
      }
    ],
    counts: {
      total: 3,
      added: 3,
      waiting: 0,
      failed: 0,
      checkPhone: 0,
      noPhone: 0
    },
    rules: { autoMessageMaxAgeDays: 7, importMax: 5000 },
    ...changes
  }
});
const lead = {
  id: "l1",
  formId: "9",
  formName: "Spring offer",
  adId: "555",
  adName: "Winter sale ad",
  name: "James Carter",
  phone: "+447700900101",
  email: null,
  answers: [{ key: "budget", label: "Your budget", value: "£500" }],
  status: "added",
  statusText: "Added to contacts",
  messaging: "no_drip",
  messagingText: "Not messaged: no drip starts on this form",
  source: "webhook",
  contactId: "c1",
  createdAt: "2026-12-14T10:00:00Z"
};

const renderTab = () =>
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
      <LeadFormsTab />
    </QueryClientProvider>
  );

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "123");
  Object.values(api).forEach((fn) => fn.mockReset());
  drips.getDrip.mockReset();
  drips.getDrip.mockResolvedValue({
    id: "d1",
    phoneNumberId: "pn-1",
    sendWindow: { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" }
  });
  member.isOwnerOrAdmin = true;
  api.listLeads.mockResolvedValue({
    status: "success",
    data: { leads: [lead], nextBefore: null }
  });
  useOrganizationStore.setState({
    activeOrganization: { _id: "org", name: "Emma's Linen House" }
  } as never);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("whether the Meta Ads page shows its Lead forms tab", () => {
  const Probe = () => {
    const { available, isChecking } = useLeadFormsAvailable();
    return <p>{isChecking ? "checking" : available ? "shown" : "hidden"}</p>;
  };
  const renderProbe = () =>
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <Probe />
      </QueryClientProvider>
    );

  it("follows the server's switch", async () => {
    api.getLeadFormsOverview.mockResolvedValue(overview({ available: false }));
    renderProbe();
    expect(await screen.findByText("hidden")).toBeTruthy();
    cleanup();

    api.getLeadFormsOverview.mockResolvedValue(overview());
    renderProbe();
    expect(await screen.findByText("shown")).toBeTruthy();
  });

  it("shows with only the server's login setup (live)", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "");
    api.getLeadFormsOverview.mockResolvedValue(
      overview({ loginConfigId: "777" })
    );
    renderProbe();
    expect(await screen.findByText("shown")).toBeTruthy();
  });

  it("stays hidden when neither the server nor the app has a login setup", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "");
    api.getLeadFormsOverview.mockResolvedValue(
      overview({ loginConfigId: null })
    );
    renderProbe();
    expect(await screen.findByText("hidden")).toBeTruthy();
  });
});

describe("the Lead forms tab", () => {
  it("sends the popup's token to connect, and nothing when it's closed", async () => {
    let answer: { authResponse?: { accessToken?: string } } = {
      authResponse: { accessToken: " fb-token " }
    };
    const login = vi.fn<
      (callback: (response: unknown) => void, options: unknown) => void
    >((callback) => callback(answer));
    (window as unknown as { FB: unknown }).FB = { login };
    api.getLeadFormsOverview.mockResolvedValue(
      overview({ pages: [], forms: [] })
    );
    api.connectLeadForms.mockResolvedValue({
      status: "success",
      data: { needsChoice: false, pages: [] }
    });
    renderTab();
    fireEvent.click(
      await screen.findByRole("button", { name: "Connect Facebook Page" })
    );
    await waitFor(() =>
      expect(api.connectLeadForms).toHaveBeenCalledWith("fb-token")
    );
    expect(login.mock.calls[0][1]).toEqual({ config_id: "123" });

    answer = {};
    fireEvent.click(
      screen.getByRole("button", { name: "Connect Facebook Page" })
    );
    expect(login).toHaveBeenCalledTimes(2);
    expect(api.connectLeadForms).toHaveBeenCalledTimes(1);
    delete (window as unknown as { FB?: unknown }).FB;
  });

  it("uses the server's login setup when the app has none (live)", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "");
    const login = vi.fn<
      (callback: (response: unknown) => void, options: unknown) => void
    >((callback) => callback({}));
    (window as unknown as { FB: unknown }).FB = { login };
    api.getLeadFormsOverview.mockResolvedValue(
      overview({ loginConfigId: "777", pages: [], forms: [] })
    );
    renderTab();
    fireEvent.click(
      await screen.findByRole("button", { name: "Connect Facebook Page" })
    );
    expect(login.mock.calls[0][1]).toEqual({ config_id: "777" });
    expect(api.connectLeadForms).not.toHaveBeenCalled();
    delete (window as unknown as { FB?: unknown }).FB;
  });

  it("shows nothing at all while lead forms aren't available", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      overview({ available: false, allowed: false, pages: [], forms: [] })
    );
    const { container } = renderTab();
    await waitFor(() =>
      expect(container.querySelector('[aria-busy="true"]')).toBeNull()
    );
    expect(container.textContent).toBe("");
    expect(screen.queryByText("See plans")).toBeNull();
  });

  it("is locked without a paid plan", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      overview({ allowed: false, pages: [], forms: [] })
    );
    renderTab();
    expect(
      await screen.findByText("Lead forms are part of every paid plan.")
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "See plans" })).toBeTruthy();
  });

  it("shows forms in short lines, the tag in the menu, and compact leads", async () => {
    api.getLeadFormsOverview.mockResolvedValue(overview());
    renderTab();
    expect(await screen.findByText("Spring offer")).toBeTruthy();
    expect(
      screen.getByText(
        "Leads from your Facebook and Instagram forms arrive here as WhatsApp contacts."
      )
    ).toBeTruthy();
    // Just the count: no "added to contacts", no warning chip at 0.
    expect(screen.getAllByText("3 leads").length).toBeGreaterThan(0);
    expect(screen.queryByText(/added to contacts/)).toBeNull();
    expect(screen.queryByText(/phone check/)).toBeNull();
    expect(screen.queryByText(/tagged/)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Add a drip" }).getAttribute("href")
    ).toBe("/drips/new?trigger=lead_form&form=9");

    // One line per lead; the details open below.
    expect(
      (await screen.findByRole("link", { name: "James Carter" })).getAttribute(
        "href"
      )
    ).toBe("/conversations?contact=c1");
    expect(screen.getByText("Added")).toBeTruthy();
    expect(screen.queryByText("Added to contacts")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Show details for James Carter" })
    );
    // The server's own sentences, and the ad's name (never its number).
    expect(screen.getByText("Added to contacts")).toBeTruthy();
    expect(
      screen.getByText("Not messaged: no drip starts on this form")
    ).toBeTruthy();
    expect(screen.getByText(/From Winter sale ad/)).toBeTruthy();
    // One form: its name isn't repeated on the lead.
    expect(screen.queryByText(/From Spring offer/)).toBeNull();
    expect(screen.queryByText(/555/)).toBeNull();
    expect(screen.getByText("Your budget")).toBeTruthy();

    const menu = await openMenu("More for Spring offer");
    expect(
      within(menu).getByText("Leads are tagged “Lead: Spring offer”")
    ).toBeTruthy();
    expect(within(menu).getByText("Import past leads")).toBeTruthy();
  });

  it("warns in the Forms header only when something needs a look", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      overview({
        counts: {
          total: 7,
          added: 6,
          waiting: 0,
          failed: 0,
          checkPhone: 1,
          noPhone: 0
        }
      })
    );
    renderTab();
    expect(await screen.findByText("7 leads")).toBeTruthy();
    expect(screen.getByText("1 needs a phone check")).toBeTruthy();
    expect(screen.queryByText(/6 added/)).toBeNull();
  });

  it("asks to connect again when a Page stopped", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      overview({
        pages: [
          {
            pageId: "1",
            name: "Emma's Linen House",
            status: "needs_reconnect",
            problemText: "Facebook stopped sharing this Page's leads.",
            connectedAt: null,
            lastLeadAt: null
          }
        ]
      })
    );
    renderTab();
    expect(
      await screen.findByText("Facebook stopped sharing this Page's leads.")
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect again" })).toBeTruthy();
  });

  it("adds waiting leads on request", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      overview({
        counts: {
          total: 4,
          added: 0,
          waiting: 4,
          failed: 0,
          checkPhone: 0,
          noPhone: 0
        }
      })
    );
    api.addWaitingLeads.mockResolvedValue({
      status: "success",
      data: { queued: 4 }
    });
    renderTab();
    expect(
      await screen.findByText("4 leads are waiting to be added.")
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Add waiting leads now" })
    );
    await waitFor(() => expect(api.addWaitingLeads).toHaveBeenCalled());
  });

  it("lets members look but not change anything", async () => {
    member.isOwnerOrAdmin = false;
    api.getLeadFormsOverview.mockResolvedValue(overview());
    renderTab();
    await screen.findByText("Spring offer");
    expect(screen.queryByRole("button", { name: /Connect/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /More for/ })).toBeNull();
  });
});

describe("a form's Welcome message", () => {
  const welcome = (changes: Record<string, unknown> = {}) => ({
    dripId: "d1",
    templateId: "t1",
    templateName: "spring_hello",
    templateLanguage: "en_US",
    components: [],
    status: "active",
    needsFix: false,
    pausedReasonText: null,
    followUps: 0,
    sendWindow: { startHour: 10, endHour: 20, timezone: "Asia/Kolkata" },
    ...changes
  });
  const formWith = (changes: Record<string, unknown>) =>
    overview({
      forms: [
        {
          formId: "9",
          pageId: "1",
          name: "Spring offer",
          metaStatus: "ACTIVE",
          leadCount: 3,
          lastLeadAt: null,
          missing: false,
          tag: "Lead: Spring offer",
          drips: [],
          ...changes
        }
      ]
    });

  it("isn't shown by a server without the welcome message", async () => {
    api.getLeadFormsOverview.mockResolvedValue(overview());
    renderTab();
    await screen.findByText("Spring offer");
    expect(screen.queryByText(/[Ww]elcome/)).toBeNull();
    expect(screen.getByRole("link", { name: "Add a drip" })).toBeTruthy();
  });

  it("sets one up: a template, the tick the first time, and the number", async () => {
    api.getLeadFormsOverview.mockResolvedValue(formWith({ welcome: null }));
    api.setLeadFormWelcome.mockResolvedValue({
      status: "success",
      data: { welcome: welcome() }
    });
    renderTab();
    fireEvent.click(
      await screen.findByRole("button", { name: "Add welcome message" })
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        "Every new lead from this form gets this message right away."
      )
    ).toBeTruthy();
    // Approved templates, never login codes.
    expect(await within(dialog).findByText("thanks_for_asking")).toBeTruthy();
    expect(within(dialog).queryByText("login_code")).toBeNull();
    fireEvent.click(within(dialog).getByText("spring_hello"));
    expect(within(dialog).getByText("Hello from spring_hello")).toBeTruthy();

    // The tick first.
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      within(dialog).getByText(
        "Confirm that people who fill this form agreed to get WhatsApp messages from you."
      )
    ).toBeTruthy();
    expect(api.setLeadFormWelcome).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByText(
        "People who fill this form agreed to get WhatsApp messages from us."
      )
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.setLeadFormWelcome).toHaveBeenCalledWith("9", {
        templateId: "t1",
        components: [],
        consentConfirmed: true,
        phoneNumberId: "pn-1"
      })
    );
  });

  it("shows the template, its follow-ups and a pause, and changes it without the tick", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      formWith({ welcome: welcome({ status: "paused", followUps: 2 }) })
    );
    api.setLeadFormWelcome.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message:
            "The welcome message was just set up. Refresh the page to see it."
        }
      }
    });
    renderTab();
    expect(await screen.findByText("Spring hello")).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "+ 2 follow-ups" }).getAttribute("href")
    ).toBe("/drips/d1");
    expect(
      screen.getByRole("link", { name: "Add follow-up" }).getAttribute("href")
    ).toBe("/drips/new?trigger=lead_form&form=9");

    const menu = await openMenu("More for Spring offer");
    fireEvent.click(within(menu).getByText("Change welcome message"));
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("Hello from spring_hello")
    ).toBeTruthy();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Change" }));
    fireEvent.click(within(dialog).getByText("thanks_for_asking"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.setLeadFormWelcome).toHaveBeenCalledWith("9", {
        templateId: "t2",
        components: []
      })
    );
    // The server's sentence, as sent.
    expect(
      await within(dialog).findByText(
        "The welcome message was just set up. Refresh the page to see it."
      )
    ).toBeTruthy();
  });

  it("says why Whatching paused it", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      formWith({
        welcome: welcome({
          status: "paused",
          needsFix: true,
          pausedReasonText:
            "WhatsApp paused the template “Spring hello”. Choose another one."
        })
      })
    );
    renderTab();
    expect(
      await screen.findByText(
        "WhatsApp paused the template “Spring hello”. Choose another one."
      )
    ).toBeTruthy();
    expect(screen.queryByText("Paused")).toBeNull();
  });

  it("turns it off after a confirm", async () => {
    api.getLeadFormsOverview.mockResolvedValue(
      formWith({ welcome: welcome() })
    );
    api.removeLeadFormWelcome.mockResolvedValue({
      status: "success",
      data: { welcome: null }
    });
    renderTab();
    const menu = await openMenu("More for Spring offer");
    fireEvent.click(within(menu).getByText("Turn off welcome message"));
    const confirm = await screen.findByRole("alertdialog");
    expect(
      within(confirm).getByText(
        "New leads from this form won't get the welcome message, and messages not sent yet won't go out."
      )
    ).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: "Turn off" }));
    await waitFor(() =>
      expect(api.removeLeadFormWelcome).toHaveBeenCalledWith("9")
    );
  });

  it("shows members the line without buttons", async () => {
    member.isOwnerOrAdmin = false;
    api.getLeadFormsOverview.mockResolvedValue(
      formWith({ welcome: welcome() })
    );
    renderTab();
    expect(await screen.findByText("Spring hello")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /More for/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /welcome/ })).toBeNull();
  });
});

describe("choosing Pages after the Facebook login", () => {
  it("greys out Pages that can't be connected, with the reason", async () => {
    const { ChooseLeadPagesDialog } = await import(
      "@/components/leadForms/ConnectLeadPages"
    );
    api.connectLeadPages.mockResolvedValue({
      status: "success",
      data: {
        results: [{ pageId: "1", name: "Emma's Linen House", connected: true }]
      }
    });
    const onConnected = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChooseLeadPagesDialog
          pages={[
            {
              pageId: "1",
              name: "Emma's Linen House",
              connected: false,
              connectedElsewhere: false,
              canReadLeads: true
            },
            {
              pageId: "2",
              name: "Emma's Bakery",
              connected: false,
              connectedElsewhere: true,
              canReadLeads: true
            }
          ]}
          onClose={() => undefined}
          onConnected={onConnected}
        />
      </QueryClientProvider>
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Connected to another Whatching workspace")
    ).toBeTruthy();
    const boxes = within(dialog).getAllByRole("checkbox");
    expect(boxes[1].hasAttribute("disabled")).toBe(true);
    fireEvent.click(boxes[0]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Connect" }));
    await waitFor(() =>
      expect(api.connectLeadPages).toHaveBeenCalledWith(["1"])
    );
    await waitFor(() => expect(onConnected).toHaveBeenCalled());
  });
});
