import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  StoreConnection,
  StoreResponse
} from "@/client-api/types/stores.type";

// Radix's select needs these in jsdom.
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;

// Radix's checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const getStore = vi.fn();
const getStoreOrders = vi.fn();
const getStoreStatuses = vi.fn();
const getStoreSummary = vi.fn();
const getStoreCarts = vi.fn();
const createStoreTemplates = vi.fn();
const updateStoreSettings = vi.fn();
// The Store page keeps its tab and filter in the URL.
const routerQuery: Record<string, string> = {};
const routerReplace = vi.fn();

vi.mock("@/client-api/functions/stores", () => ({
  getStore: () => getStore(),
  getStoreOrders: (args: unknown) => getStoreOrders(args),
  getStoreStatuses: () => getStoreStatuses(),
  getStoreSummary: () => getStoreSummary(),
  getStoreCarts: (args: unknown) => getStoreCarts(args),
  checkStoreConnection: vi.fn(),
  connectWooCommerce: vi.fn(),
  createStoreTemplates: (args: unknown) => createStoreTemplates(args),
  disconnectStore: vi.fn(),
  updateStoreSettings: (...args: unknown[]) => updateStoreSettings(...args)
}));
vi.mock("@/client-api/functions/templates", () => ({
  getAllTemplates: () =>
    Promise.resolve({
      status: "success",
      data: {
        templates: [
          {
            _id: "t1",
            name: "store_order_confirmed",
            language: "en",
            status: "APPROVED",
            category: "UTILITY",
            wabaId: "waba-1",
            components: [
              {
                type: "BODY",
                text: "Hi {{1}}, thanks for order #{{2}} at {{3}}. Total {{4}}."
              }
            ]
          }
        ]
      }
    })
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: () => true,
    isOwner: true,
    isLoading: false
  })
}));
const getStoreAddonOffer = vi.fn();
const startStoreAddon = vi.fn();
vi.mock("@/client-api/functions/organizations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getStoreAddonOffer: () => getStoreAddonOffer(),
  startStoreAddon: () => startStoreAddon(),
  syncStoreAddon: vi.fn(),
  cancelStoreAddon: vi.fn()
}));
const OFFER_LINE =
  "₹299.40 today for the days until your plan renews on 26 Dec 2026, then ₹499 a month with your plan.";
const offer = (extra: object = {}) => ({
  status: "success",
  data: {
    canBuy: true,
    message: null,
    needsBillingProfile: false,
    startsAt: "2026-12-26T00:00:00.000Z",
    todayPaise: 29940,
    monthlyPaise: 49900,
    withPlan: true,
    summary: OFFER_LINE,
    ...extra
  }
});
vi.mock("@/components/whatsapp/WhatsAppNumberSwitcher", () => ({
  useWhatsAppNumberContext: () => ({
    numbers: [
      {
        phoneNumberId: "p1",
        wabaId: "waba-1",
        displayPhoneNumber: "+91 70447 02435",
        isDefault: true
      },
      {
        phoneNumberId: "p2",
        wabaId: "waba-1",
        displayPhoneNumber: "+91 98310 59165",
        isDefault: false
      }
    ]
  })
}));
vi.mock("next/router", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: routerReplace,
    query: routerQuery,
    pathname: "/store"
  })
}));

const { ConnectedStore } = await import("@/components/store/ConnectedStore");
const { StoreConnectForm, StoreFreeAccessLine, StorePlanNotice } = await import(
  "@/components/store/StoreConnectScreens"
);
const { StorePastOrders } = await import("@/components/store/StorePastOrders");
const { useStore } = await import("@/hooks/useStore");
const { formatDayMonth } = await import("@/lib/storePage");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
);

const connection = (
  status: StoreConnection["status"],
  extra: Partial<StoreConnection> = {}
): StoreConnection => ({
  id: "c1",
  platform: "woocommerce",
  status,
  storeUrl: "https://shop.example",
  storeName: "Emma's Shop",
  lastSyncAt: new Date().toISOString(),
  settings: {
    shippedStatuses: ["completed"],
    messages: {
      order_confirmed: {
        enabled: true,
        templateName: "store_order_confirmed",
        templateLanguage: "en"
      },
      cod_confirmation: { enabled: true },
      order_shipped: { enabled: true },
      order_cancelled: { enabled: false }
    },
    customStatusRules: [
      {
        status: "out-for-delivery",
        statusLabel: "Out for delivery",
        enabled: true
      }
    ],
    cod: { autoCancel: false, paymentMethods: ["cod"] }
  },
  ...extra
});

const storeData = (
  storeConnection: StoreConnection | null
): StoreResponse["data"] => ({
  enabledForPlan: true,
  connection: storeConnection,
  templateVariables: {
    order_confirmed: [{ variable: "{{1}}", label: "Customer’s first name" }],
    cod_confirmation: [
      { variable: "{{1}}", label: "Customer’s first name" },
      { variable: "{{2}}", label: "Order number" },
      { variable: "{{3}}", label: "Store name" }
    ],
    custom_status: [{ variable: "{{4}}", label: "Order status" }]
  },
  readyMadeTemplates: [
    {
      kind: "order_confirmed",
      name: "store_order_confirmed",
      body: "Hi {{1}}",
      buttons: []
    },
    {
      kind: "cod_confirmation",
      name: "store_cod_confirmation",
      body: "Hi {{1}}, you placed order #{{2}} with {{3}}.",
      buttons: ["Confirm order", "Cancel order"]
    }
  ]
});

const renderStore = (
  storeConnection: StoreConnection,
  query: Record<string, string> = {}
) => {
  Object.assign(routerQuery, query);
  return render(
    <ConnectedStore data={storeData(storeConnection)} enabledForPlan />,
    { wrapper }
  );
};

/** Radix tabs switch on mouse-down. */
const openTab = (name: string) =>
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

/** The "···" menu, then one of its items. */
const chooseFromMenu = async (item: string) => {
  fireEvent.keyDown(
    screen.getByRole("button", { name: "More store options" }),
    { key: "Enter" }
  );
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
};

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(routerQuery)) delete routerQuery[key];
  getStoreSummary.mockResolvedValue({
    status: "success",
    data: {
      month: "2026-11",
      ordersMessaged: 21,
      cod: {
        waiting: 1,
        confirmed: 8,
        cancelRequested: 0,
        cancelled: 2,
        noReply: 1
      },
      carts: {
        remindersSent: 0,
        recoveredCount: 3,
        recoveredTotals: [{ currency: "INR", amount: "897.00" }]
      },
      notSent: { orders: 1, cartReminders: 0 }
    }
  });
  getStoreCarts.mockResolvedValue({
    status: "success",
    data: {
      page: 1,
      limit: 25,
      total: 0,
      summary: { recoveredCount: 0, recoveredTotals: [] },
      carts: []
    }
  });
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Emma's Shop" }
  } as never);
  getStoreStatuses.mockResolvedValue({
    status: "success",
    data: {
      statuses: [
        { slug: "completed", name: "Completed" },
        { slug: "out-for-delivery", name: "Out for delivery" },
        { slug: "packed", name: "Packed" }
      ]
    }
  });
  getStoreOrders.mockImplementation(async (args: { show?: string }) =>
    args.show === "not_sent"
      ? {
          status: "success",
          data: { page: 1, limit: 25, total: 0, orders: [] }
        }
      : ordersPage
  );
});

const ordersPage = {
  status: "success",
  data: {
    page: 1,
    limit: 25,
    total: 1,
    orders: [
      {
        id: "o1",
        orderNumber: "1201",
        status: "processing",
        isCod: true,
        total: "1499.00",
        currency: "INR",
        customerName: "Asha Rao",
        subscriberId: "s1",
        placedAt: new Date().toISOString(),
        cod: { state: "awaiting" },
        messages: [
          {
            kind: "cod_confirmation",
            status: "skipped",
            reason: "No template is chosen for this message yet."
          },
          { kind: "status_out-for-delivery", status: "read" }
        ]
      }
    ]
  }
};

describe("Store screens", () => {
  it("shows the store card, this month's summary and the Overview", async () => {
    renderStore(connection("connected"));
    expect(screen.getByText("Emma's Shop")).toBeTruthy();
    expect(screen.getByText("Connected")).toBeTruthy();
    expect(screen.getByText(/· WooCommerce · checked just now/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "shop.example" }).getAttribute("href")
    ).toBe("https://shop.example");

    // Summary
    expect(await screen.findByText("Orders messaged")).toBeTruthy();
    expect(screen.getByText("21")).toBeTruthy();
    expect(screen.getByText("8 confirmed")).toBeTruthy();
    expect(
      screen.getByText("2 cancelled · 1 no reply · 1 waiting")
    ).toBeTruthy();
    expect(screen.getByText("₹897.00")).toBeTruthy();
    expect(screen.getByText("Link the plugin to start")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /This month · see why/ })
    ).toBeTruthy();

    // Tabs: no Cart reminders without the plugin field.
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Overview",
      "Order messages",
      "Activity"
    ]);
    expect(
      screen
        .getByRole("tab", { name: "Overview" })
        .getAttribute("aria-selected")
    ).toBe("true");

    // What customers receive
    expect(screen.getByText("What your customers receive")).toBeTruthy();
    expect(screen.getByText("Order confirmed")).toBeTruthy();
    expect(screen.getByText("Cash on delivery check")).toBeTruthy();
    expect(screen.getByText("Order completed")).toBeTruthy();
    expect(screen.getByText("When the order is marked Completed")).toBeTruthy();
    expect(screen.getByText("Order cancelled")).toBeTruthy();
    expect(
      screen.getByText("When the order moves to Out for delivery")
    ).toBeTruthy();
    expect(screen.getAllByText("On")).toHaveLength(1);
    expect(screen.getAllByText("Off")).toHaveLength(1);
    // Switched on without a template: nothing is sent, so not "On".
    expect(screen.getAllByText("Choose a template")).toHaveLength(3);

    // Setup, which stays
    expect(screen.getByText("Orders reach Whatching")).toBeTruthy();
    expect(
      await screen.findByText("1 of 4 have an approved template")
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Create ready-made templates" })
    ).toBeTruthy();
    // Two numbers and none chosen.
    expect(
      screen.getByRole("button", { name: "Choose a number" })
    ).toBeTruthy();
    expect(
      screen.getByText(
        /Meta, which runs WhatsApp, charges its own small fee for each order message and cart reminder delivered. Meta bills it to your WhatsApp Business account; Whatching doesn.t charge or collect it./
      )
    ).toBeTruthy();
  });

  it("explains the COD check switch and shows a refused COD template's reason", async () => {
    updateStoreSettings.mockRejectedValue({
      response: {
        status: 400,
        data: {
          message:
            "This template’s first button looks like Cancel. The cash-on-delivery template needs Confirm first, then Cancel."
        }
      }
    });
    renderStore(connection("connected"));
    openTab("Order messages");
    expect(
      await screen.findByText(
        "When this is off, cash-on-delivery buyers get the ‘Order confirmed’ message instead."
      )
    ).toBeTruthy();
    const picker = screen.getByRole("combobox", {
      name: "Template for Cash on delivery check"
    });
    fireEvent.keyDown(picker, { key: "Enter" });
    fireEvent.click(
      await screen.findByRole("option", { name: /Store order confirmed/ })
    );
    expect(
      await screen.findByText(
        "This template’s first button looks like Cancel. The cash-on-delivery template needs Confirm first, then Cancel."
      )
    ).toBeTruthy();
  });

  it("opens Order messages, with what each customer reads", async () => {
    renderStore(connection("connected"));
    openTab("Order messages");
    expect(routerReplace).toHaveBeenCalledWith(
      { pathname: "/store", query: { tab: "messages" } },
      undefined,
      { shallow: true, scroll: false }
    );
    expect(
      screen.getByText(
        "Turn messages on or off. Each preview shows what a customer reads."
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Ready-made templates" })
    ).toBeTruthy();

    expect(
      await screen.findByText(
        "Hi Emma, thanks for order #1042 at Emma's Shop. Total ₹499.00."
      )
    ).toBeTruthy();
    // A small dropdown that reads the chosen template's name; approved
    // is the normal case, so there's no pill for it.
    expect(
      screen.getByRole("combobox", { name: "Template for Order confirmed" })
        .textContent
    ).toBe("Store order confirmed");
    expect(screen.queryByText("Approved by WhatsApp")).toBe(null);
    // The others have no template yet.
    expect(
      screen.getAllByText("Choose a template to see what customers will read.")
    ).toHaveLength(4);
    expect(
      screen.getByRole("combobox", {
        name: "Template for Cash on delivery check"
      }).textContent
    ).toBe("Choose template");

    expect(screen.getByText("Send when an order is marked")).toBeTruthy();
    expect(screen.getByText("Message for other order statuses")).toBeTruthy();
    expect(
      screen.getByText(
        /like Refunded, or one added by a shipping plugin\. Up to 10\./
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("switch", {
        name: "Cancel the order when the customer taps Cancel"
      })
    ).toBeTruthy();
    expect(
      screen.getByText(/Cash-on-delivery payment methods/).textContent
    ).toBe("Cash-on-delivery payment methods: Cash on delivery · Change");
    expect(screen.getByText(/Customers get tags you can use/)).toBeTruthy();
  });

  it("offers ready-made templates for the messages without one", async () => {
    createStoreTemplates.mockResolvedValue({
      status: "success",
      data: {
        results: [
          { kind: "cod_confirmation", outcome: "created", status: "PENDING" }
        ]
      }
    });
    renderStore(connection("connected"), { tab: "messages" });
    // Wait for the templates, so the dialog knows which are set up.
    await screen.findByText(
      "Hi Emma, thanks for order #1042 at Emma's Shop. Total ₹499.00."
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Ready-made templates" })
    );

    expect(await screen.findByText("Already set up")).toBeTruthy();
    expect(screen.getByText("No approved template")).toBeTruthy();
    expect(
      screen
        .getByRole("checkbox", { name: "Create “Order confirmed”" })
        .getAttribute("aria-checked")
    ).toBe("false");
    expect(
      screen
        .getByRole("checkbox", { name: "Create “Cash on delivery check”" })
        .getAttribute("aria-checked")
    ).toBe("true");
    // What customers see, with its buttons.
    expect(
      screen.getByText("Hi Emma, you placed order #1042 with Emma's Shop.")
    ).toBeTruthy();
    expect(screen.getByText("Confirm order")).toBeTruthy();

    const text = screen.getByLabelText(
      "Cash on delivery check message"
    ) as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole("button", { name: "Order number" }));
    expect(text.value.match(/\{\{2\}\}/g)).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Create 1 template" }));
    await waitFor(() =>
      expect(createStoreTemplates).toHaveBeenCalledWith({
        connectionId: "c1",
        payload: {
          language: "en",
          kinds: ["cod_confirmation"],
          bodyOverrides: { cod_confirmation: text.value.trim() }
        }
      })
    );
    expect(
      await screen.findByText(/Created and selected. Waiting for WhatsApp/)
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  });

  it("lists orders in Activity, with filters", async () => {
    renderStore(connection("connected"), { tab: "activity" });
    expect(await screen.findByText("#1201")).toBeTruthy();
    expect(screen.getByText("Asha Rao")).toBeTruthy();
    expect(screen.getByText("₹1,499.00")).toBeTruthy();
    // The filter, and the order's cash-on-delivery state.
    expect(screen.getAllByText("Waiting for customer")).toHaveLength(2);
    expect(
      screen.getByText("No template is chosen for this message yet.")
    ).toBeTruthy();
    expect(screen.getByText("Out for delivery")).toBeTruthy();

    const notSent = screen.getByRole("button", { name: /Not sent/ });
    // This month's count from the summary.
    await waitFor(() =>
      expect(notSent.textContent).toBe("Not sent this month1")
    );
    fireEvent.click(notSent);
    expect(
      await screen.findByText(
        "Nothing to fix this month. Every message went out."
      )
    ).toBeTruthy();
    expect(getStoreOrders).toHaveBeenCalledWith({
      connectionId: "c1",
      page: 1,
      limit: 25,
      show: "not_sent"
    });
    expect(notSent.getAttribute("aria-pressed")).toBe("true");
  });

  it("opens Activity's Not sent orders from the summary", async () => {
    renderStore(connection("connected"));
    fireEvent.click(
      await screen.findByRole("button", { name: /This month · see why/ })
    );
    expect(
      screen
        .getByRole("tab", { name: "Activity" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen
        .getByRole("button", { name: /Not sent/ })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("keeps Reconnect and Disconnect in the store's menu", async () => {
    renderStore(connection("connected"));
    await chooseFromMenu("Reconnect");
    expect(await screen.findByText("Reconnect your store?")).toBeTruthy();
  });

  it("says disconnecting a Shopify store cancels its Shopify subscription", async () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        billingProvider: "shopify",
        shopifyBilling: {
          shopDomain: "asha.myshopify.com",
          status: "ACTIVE",
          currentPeriodEnd: "2099-01-28T10:00:00Z"
        }
      }
    } as never);
    renderStore(connection("connected", { platform: "shopify" }));
    await chooseFromMenu("Disconnect store");
    expect(
      await screen.findByText(
        /This also cancels your Shopify subscription\. Everything keeps working until 28 Jan 2099\./
      )
    ).toBeTruthy();
  });

  it("doesn't mention Shopify when disconnecting a WooCommerce store", async () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        shopifyBilling: { status: "ACTIVE", currentPeriodEnd: "2099-01-28" }
      }
    } as never);
    renderStore(connection("connected"));
    await chooseFromMenu("Disconnect store");
    await screen.findByText("Disconnect Emma's Shop?");
    expect(screen.queryByText(/Shopify subscription/)).toBe(null);
  });

  it("explains a store that needs attention and offers Reconnect", () => {
    renderStore(
      connection("needs_attention", {
        attention: {
          reason: "unreachable",
          message:
            "Whatching hasn’t been able to reach your store for the last 30 minutes."
        }
      })
    );
    expect(screen.getByText("Needs attention")).toBeTruthy();
    expect(
      screen.getAllByText(/for the last 30 minutes/).length
    ).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Reconnect" })).toBeTruthy();
  });

  it("hides Check connection while the store is still setting up", () => {
    render(
      <ConnectedStore
        data={storeData(connection("connecting"))}
        enabledForPlan
      />,
      { wrapper }
    );
    expect(screen.getByText("Setting up")).toBeTruthy();
    expect(screen.getByText(/finishing setting up your store/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check connection" })).toBe(
      null
    );
  });

  it("shows why the last setup failed on the connect screen", () => {
    render(
      <StoreConnectForm
        previous={connection("disconnected", {
          setupFailure: { message: "Setting up took too long." }
        })}
      />,
      { wrapper }
    );
    expect(screen.getByText("Setting up took too long.")).toBeTruthy();
    expect(screen.getByPlaceholderText("https://yourstore.com")).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Connect WooCommerce"
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      screen.getByText(
        "WooCommerce will ask you to approve Whatching. We use it to read your orders, add order notes and get order updates."
      )
    ).toBeTruthy();
    // Before you start: the three things that make connecting fail.
    expect(screen.getByText("Before you start")).toBeTruthy();
    expect(screen.getByText(/address starts with https:\/\//)).toBeTruthy();
    expect(screen.getByText(/Settings › Permalinks isn.t set to/)).toBeTruthy();
    expect(screen.getByText(/sign in to your WordPress admin/)).toBeTruthy();
  });

  it("connects a Shopify store from the Shopify App Store", () => {
    render(
      <StoreConnectForm
        previous={connection("disconnected", { platform: "shopify" })}
      />,
      { wrapper }
    );
    // The last store was Shopify: Shopify is picked.
    expect(screen.getByText("Connect your Shopify store")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Install from the Shopify App Store/ })
        .getAttribute("href")
    ).toBe("https://apps.shopify.com/whatching-1");
    expect(screen.queryByPlaceholderText("https://yourstore.com")).toBe(null);
    // WooCommerce is one tap away.
    fireEvent.click(screen.getByRole("button", { name: "WooCommerce" }));
    expect(screen.getByPlaceholderText("https://yourstore.com")).toBeTruthy();
  });

  it("says a Store add-on paid here moves to Shopify billing once linked", () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        planTier: "pro",
        storeAccess: {
          available: true,
          reason: null,
          priceMonthly: 499,
          priceIncludesGst: true,
          addon: { status: "active", source: "razorpay" }
        }
      }
    } as never);
    render(
      <StoreConnectForm
        previous={connection("disconnected", { platform: "shopify" })}
      />,
      { wrapper }
    );
    expect(
      screen.getByText(
        "Once your Shopify store is linked, Shopify bills the Store add-on and your current one here stops renewing. The days you've paid are kept."
      )
    ).toBeTruthy();
  });

  it("keeps a disconnected store's past orders for 30 days", async () => {
    const disconnectedAt = new Date(Date.now() - 3 * 86_400_000);
    const previous = connection("disconnected", {
      disconnectedAt: disconnectedAt.toISOString()
    });
    render(
      <>
        <StoreConnectForm previous={previous} />
        <StorePastOrders connection={previous} />
      </>,
      { wrapper }
    );
    expect(
      screen.getByText(
        `You disconnected Emma's Shop on ${formatDayMonth(disconnectedAt)}. Connect it again below.`
      )
    ).toBeTruthy();
    expect(
      screen.getByText(/cash-on-delivery checks and completed-order updates/)
    ).toBeTruthy();
    expect(screen.getByText("Past orders from Emma's Shop")).toBeTruthy();
    const until = new Date(disconnectedAt.getTime() + 30 * 86_400_000);
    expect(
      screen.getByText(`Kept until ${formatDayMonth(until)}, then deleted.`)
    ).toBeTruthy();
    expect(await screen.findByText("#1201")).toBeTruthy();
    // No carts: no Carts list.
    await waitFor(() => expect(getStoreCarts).toHaveBeenCalled());
    expect(screen.queryByText("Carts")).toBe(null);
  });

  it("shows nothing once a disconnected store's history is gone", () => {
    const { container } = render(
      <StorePastOrders
        connection={connection("disconnected", {
          disconnectedAt: new Date(Date.now() - 31 * 86_400_000).toISOString()
        })}
      />,
      { wrapper }
    );
    expect(container.innerHTML).toBe("");
    expect(getStoreOrders).not.toHaveBeenCalled();
  });

  it("explains the add-on and sells it right here to a paid workspace", async () => {
    getStoreAddonOffer.mockResolvedValue(offer());
    startStoreAddon.mockReturnValue(new Promise(() => {}));
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        planTier: "basic",
        storeAccess: {
          available: false,
          reason: null,
          priceMonthly: 499,
          priceIncludesGst: true,
          addon: { status: "none" }
        }
      }
    } as never);
    render(<StorePlanNotice />, { wrapper });
    expect(screen.getByText("Order updates")).toBeTruthy();
    expect(screen.getByText("Cash on delivery")).toBeTruthy();
    expect(screen.getByText("WooCommerce")).toBeTruthy();
    // WooCommerce is picked first; Shopify is the other choice.
    expect(
      screen
        .getByRole("button", { name: /WooCommerce/ })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.getByText("Store add-on: ₹499/month incl. GST")).toBeTruthy();
    expect(await screen.findByText(OFFER_LINE)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add Store add-on" }));
    await waitFor(() => expect(startStoreAddon).toHaveBeenCalled());
    // Bought here, not on another page.
    expect(screen.queryByRole("link", { name: /Billing/ })).toBe(null);
  });

  it("picking Shopify makes installing from the Shopify App Store the main step", async () => {
    getStoreAddonOffer.mockResolvedValue(offer());
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        planTier: "basic",
        storeAccess: {
          available: false,
          reason: null,
          priceMonthly: 499,
          priceIncludesGst: true,
          addon: { status: "none" }
        }
      }
    } as never);
    render(<StorePlanNotice />, { wrapper });
    fireEvent.click(screen.getByRole("button", { name: /Shopify/ }));
    const install = screen.getByRole("link", {
      name: /Install from the Shopify App Store/
    });
    expect(install.getAttribute("href")).toBe(
      "https://apps.shopify.com/whatching-1"
    );
    expect(install.getAttribute("target")).toBe("_blank");
    expect(
      screen.getByText(
        /Choose “I already use Whatching”, sign in, and pick “Emma's Shop” to link your store/
      )
    ).toBeTruthy();
    // Shopify bills it: no Whatching add-on to buy here.
    expect(screen.queryByRole("button", { name: "Add Store add-on" })).toBe(
      null
    );
    expect(screen.queryByText("Store add-on: ₹499/month incl. GST")).toBe(null);
  });

  it("uses the listing address from the environment when set", () => {
    vi.stubEnv(
      "NEXT_PUBLIC_SHOPIFY_LISTING_URL",
      "https://apps.shopify.com/whatching"
    );
    try {
      useOrganizationStore.setState({
        activeOrganization: {
          _id: "org-1",
          name: "Emma's Shop",
          planTier: "none",
          shopifyBilling: { shopDomain: "emma.myshopify.com" }
        }
      } as never);
      render(<StorePlanNotice />, { wrapper });
      // A Shopify store we know of starts on Shopify.
      expect(
        screen
          .getByRole("link", { name: /Install from the Shopify App Store/ })
          .getAttribute("href")
      ).toBe("https://apps.shopify.com/whatching");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("says why it can't be bought now", async () => {
    getStoreAddonOffer.mockResolvedValue(
      offer({
        canBuy: false,
        message:
          "Your plan ends on 26 Dec 2026. Resume it to add the Store add-on."
      })
    );
    useOrganizationStore.setState({
      activeOrganization: { _id: "org-1", name: "Emma's Shop", planTier: "pro" }
    } as never);
    render(<StorePlanNotice />, { wrapper });
    expect(
      await screen.findByText(
        /Your plan ends on 26 Dec 2026. Resume it to add the Store add-on./
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Plan & billing" }).getAttribute("href")
    ).toBe("/settings/billing");
    expect(screen.queryByRole("button", { name: "Add Store add-on" })).toBe(
      null
    );
  });

  it("asks a workspace without a plan to choose one first", () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        planTier: "none"
      }
    } as never);
    render(<StorePlanNotice />, { wrapper });
    expect(screen.getByText("Store add-on: ₹499/month incl. GST")).toBeTruthy();
    // The three steps, then the one button.
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent)
    ).toEqual(
      expect.arrayContaining([
        "1 Choose a plan",
        "2 Add the Store add-on",
        "3 Connect your store"
      ])
    );
    expect(
      screen.getByRole("link", { name: "Choose a plan" }).getAttribute("href")
    ).toBe("/plans");
    expect(getStoreAddonOffer).not.toHaveBeenCalled();
  });

  it("shows no price here to a workspace linked to Shopify", () => {
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        planTier: "none",
        billingProvider: "shopify",
        storeAccess: {
          available: false,
          reason: null,
          priceMonthly: 499,
          priceIncludesGst: true
        }
      }
    } as never);
    render(<StorePlanNotice />, { wrapper });
    expect(screen.queryByText(/Store add-on: ₹/)).toBe(null);
    expect(
      screen.getByRole("link", { name: /Choose a plan in Shopify/ })
    ).toBeTruthy();
  });

  it("says store messages are paused when the add-on is off", async () => {
    getStoreAddonOffer.mockResolvedValue(offer());
    useOrganizationStore.setState({
      activeOrganization: { _id: "org-1", name: "Emma's Shop", planTier: "pro" }
    } as never);
    render(
      <ConnectedStore
        data={storeData(connection("connected"))}
        enabledForPlan={false}
      />,
      { wrapper }
    );
    expect(
      screen.getByText("Store messages are paused: the Store add-on is off.")
    ).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: "Add Store add-on" })
    ).toBeTruthy();
  });

  it("offers to keep the store after the trial", async () => {
    getStoreAddonOffer.mockResolvedValue(
      offer({
        summary: "Free until 12 Dec 2026, then ₹499 a month.",
        withPlan: false
      })
    );
    useOrganizationStore.setState({
      activeOrganization: {
        _id: "org-1",
        name: "Emma's Shop",
        planTier: "basic",
        subscriptionStatus: "trialing",
        trialEndsAt: "2026-12-12T00:00:00.000Z",
        storeAccess: {
          available: true,
          reason: "trial",
          priceMonthly: 499,
          priceIncludesGst: true,
          addon: { status: "none" }
        }
      }
    } as never);
    render(<StoreFreeAccessLine />, { wrapper });
    expect(screen.getByText("Included in your free trial.")).toBeTruthy();
    expect(
      screen.getByText(
        "After 12 Dec 2026: ₹499 a month incl. GST if you keep it."
      )
    ).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: "Keep it after the trial" })
    ).toBeTruthy();
  });
});

describe("a connected Shopify store", () => {
  const shopify = (
    status: StoreConnection["status"] = "connected",
    extra: Partial<StoreConnection> = {}
  ) => {
    const base = connection(status);
    return {
      ...base,
      platform: "shopify" as const,
      storeUrl: "https://whatching-demo.myshopify.com",
      storeName: "Whatching Demo",
      settings: { ...base.settings, customStatusRules: [] },
      ...extra
    };
  };

  it("says Shopify, with no cart reminders and Shopify's message names", async () => {
    renderStore(shopify());
    expect(
      screen.getByText(/whatching-demo\.myshopify\.com/).parentElement
        ?.textContent
    ).toMatch(/· Shopify/);
    expect(await screen.findByText("Orders messaged")).toBeTruthy();
    expect(screen.queryByText("Carts recovered")).toBe(null);
    expect(screen.queryByRole("tab", { name: "Cart reminders" })).toBe(null);
    expect(screen.getByText("Order shipped")).toBeTruthy();
    expect(
      screen.getByText("When you mark the order fulfilled in Shopify")
    ).toBeTruthy();
    expect(screen.queryByText(/WooCommerce|plugin|cart reminder/i)).toBe(null);
    // Shopify has no order statuses to read.
    expect(getStoreStatuses).not.toHaveBeenCalled();
  });

  it("has no status choices in Order messages, and Shopify's cash-on-delivery words", async () => {
    renderStore(shopify());
    openTab("Order messages");
    expect(
      await screen.findByText(
        "Sent when you mark the order fulfilled in Shopify."
      )
    ).toBeTruthy();
    expect(screen.queryByText("Send when an order is marked")).toBe(null);
    expect(screen.queryByText("Message for other order statuses")).toBe(null);
    expect(
      screen.getByRole("switch", {
        name: "Cancel the order in Shopify when the customer taps Cancel"
      })
    ).toBeTruthy();
    expect(screen.queryByText(/payment methods/)).toBe(null);
    expect(screen.getByText(/tagged on the order in Shopify/)).toBeTruthy();
    expect(screen.queryByText(/WooCommerce|Completed/)).toBe(null);
  });

  it("reconnects from inside Shopify, not from here", async () => {
    renderStore(
      shopify("needs_attention", {
        attention: {
          reason: "reconnect_in_shopify",
          message:
            "Whatching needs you to open the Whatching app in your Shopify admin once to reconnect your store."
        }
      })
    );
    // Needing attention: only the banner's fix, not the setup line too.
    expect(
      screen.getByRole("link", { name: /Open in Shopify/ }).getAttribute("href")
    ).toMatch(/^https:\/\/admin\.shopify\.com/);
    expect(
      screen.queryByText(/This store.s plan and setup are in the Whatching app/)
    ).toBe(null);

    expect(screen.queryByRole("button", { name: "Reconnect" })).toBe(null);
    fireEvent.keyDown(
      screen.getByRole("button", { name: "More store options" }),
      { key: "Enter" }
    );
    await screen.findByRole("menuitem", { name: "Disconnect store" });
    expect(screen.queryByRole("menuitem", { name: "Reconnect" })).toBe(null);
  });

  it("says a connected Shopify store's setup is inside Shopify admin", () => {
    renderStore(shopify());
    expect(
      screen.getByText(
        /This store.s plan and setup are in the Whatching app inside your Shopify admin\./
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Open in Shopify/ }).getAttribute("href")
    ).toMatch(/^https:\/\/admin\.shopify\.com/);
  });

  it("says the app stays in Shopify after disconnecting", async () => {
    const stores = await import("@/client-api/functions/stores");
    vi.mocked(stores.disconnectStore).mockResolvedValue({
      status: "success",
      data: { webhooksRemoved: true, hadAccessKey: false }
    } as never);
    const success = vi.spyOn(toast, "success");
    renderStore(shopify());
    await chooseFromMenu("Disconnect store");
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith("Your store is disconnected.", {
        description:
          "The Whatching app stays in your Shopify admin. To remove it, in Shopify go to Settings › Apps and uninstall Whatching.",
        duration: 20_000
      })
    );
    success.mockRestore();
  });
});

describe("useStore", () => {
  it("stays hidden, quietly, while the backend has no stores (404)", async () => {
    getStore.mockRejectedValue({ response: { status: 404 } });
    const { result } = renderHook(() => useStore(), { wrapper });
    await waitFor(() => expect(result.current.isHidden).toBe(true));
    expect(result.current.isAvailable).toBe(false);
    expect(getStore).toHaveBeenCalledTimes(1);
  });

  it("asks again every 5 seconds while the store is setting up", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      getStore
        .mockReset()
        .mockResolvedValueOnce({
          status: "success",
          data: storeData(connection("connecting"))
        })
        .mockResolvedValue({
          status: "success",
          data: storeData(connection("connected"))
        });
      const { result } = renderHook(
        () => useStore({ fresh: true, pollWhileSettingUp: true }),
        { wrapper }
      );
      await waitFor(() =>
        expect(result.current.data?.data.connection?.status).toBe("connecting")
      );
      await vi.advanceTimersByTimeAsync(5_000);
      await waitFor(() =>
        expect(result.current.data?.data.connection?.status).toBe("connected")
      );
      // Connected: no more asking.
      await vi.advanceTimersByTimeAsync(15_000);
      expect(getStore).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows once the backend answers", async () => {
    getStore.mockResolvedValue({ status: "success", data: storeData(null) });
    const { result } = renderHook(() => useStore(), { wrapper });
    await waitFor(() => expect(result.current.isAvailable).toBe(true));
    expect(result.current.isHidden).toBe(false);
  });
});
