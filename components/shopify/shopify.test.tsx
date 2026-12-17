import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ShopifyBilling,
  ShopifyStoreData
} from "@/client-api/types/shopify.type";
import type { StoreConnection } from "@/client-api/types/stores.type";
import { formatDate } from "@/lib/billing";

const { toast } = await import("sonner");
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

// Radix measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const api = {
  openShopifySession: vi.fn(),
  linkShopify: vi.fn(),
  unlinkShopify: vi.fn(),
  getShopifyStore: vi.fn(),
  updateShopifyStoreSettings: vi.fn(),
  createShopifyStoreTemplates: vi.fn(),
  getShopifyStoreOrders: vi.fn(),
  checkShopifyStore: vi.fn(),
  signupShopify: vi.fn(),
  getShopifyBilling: vi.fn(),
  syncShopifyBilling: vi.fn(),
  subscribeShopifyBilling: vi.fn(),
  cancelShopifyBilling: vi.fn(),
  buyShopifyAiTokens: vi.fn(),
  forgotPassword: vi.fn(),
  resendVerification: vi.fn()
};
vi.mock("@/client-api/functions/auth", () => ({
  forgotPassword: (payload: unknown) => api.forgotPassword(payload),
  resendVerification: (payload: unknown) => api.resendVerification(payload)
}));
vi.mock("@/client-api/functions/shopify", () => ({
  openShopifySession: () => api.openShopifySession(),
  linkShopify: (payload: unknown) => api.linkShopify(payload),
  unlinkShopify: () => api.unlinkShopify(),
  getShopifyStore: () => api.getShopifyStore(),
  updateShopifyStoreSettings: (payload: unknown) =>
    api.updateShopifyStoreSettings(payload),
  createShopifyStoreTemplates: (payload: unknown) =>
    api.createShopifyStoreTemplates(payload),
  getShopifyStoreOrders: (args: unknown) => api.getShopifyStoreOrders(args),
  checkShopifyStore: () => api.checkShopifyStore(),
  signupShopify: (payload: unknown) => api.signupShopify(payload),
  getShopifyBilling: () => api.getShopifyBilling(),
  syncShopifyBilling: () => api.syncShopifyBilling(),
  subscribeShopifyBilling: (product: unknown) =>
    api.subscribeShopifyBilling(product),
  cancelShopifyBilling: () => api.cancelShopifyBilling(),
  buyShopifyAiTokens: (packageId: unknown) => api.buyShopifyAiTokens(packageId)
}));

const { ShopifyApp } = await import("@/components/shopify/ShopifyApp");
const { NotInShopifyError } = await import("@/client-api/shopifyInstance");

const shop = { domain: "whatching-test.myshopify.com", name: "Whatching Test" };
const session = (linked: boolean) => ({
  status: "success",
  data: {
    shop,
    link: linked ? { workspaceName: "Acme", linkedAt: null } : null
  }
});

const connection = (extra: Partial<StoreConnection> = {}): StoreConnection => ({
  id: "c1",
  platform: "shopify",
  status: "connected",
  storeUrl: "https://whatching-test.myshopify.com",
  storeName: "Whatching Test",
  settings: {
    messages: {
      order_confirmed: { enabled: true },
      cod_confirmation: { enabled: true },
      order_shipped: { enabled: true },
      order_cancelled: { enabled: false }
    },
    cod: { autoCancel: false }
  },
  ...extra
});

const storeData = (extra: Partial<ShopifyStoreData> = {}) => ({
  status: "success",
  data: {
    enabledForPlan: true,
    connection: connection(),
    templateVariables: {
      order_shipped: [{ variable: "{{1}}", label: "Customer’s first name" }]
    },
    readyMadeTemplates: [
      {
        kind: "order_confirmed",
        name: "store_order_confirmed",
        body: "Hi {{1}}, thanks for your order.",
        buttons: []
      }
    ],
    workspace: { id: "w1", name: "Acme" },
    whatsappConnected: false,
    whatchingUrl: "https://app.whatching.example",
    templates: [
      {
        name: "store_order_confirmed",
        language: "en",
        category: "UTILITY",
        status: "APPROVED"
      }
    ],
    ...extra
  }
});

const billing = (extra: Partial<ShopifyBilling> = {}) => ({
  status: "success",
  data: {
    path: "none",
    billedBy: "whatching",
    products: [],
    current: {
      product: null,
      status: null,
      trialEndsAt: null,
      currentPeriodEnd: null
    },
    plan: { tier: "pro" },
    aiTokenPacks: [],
    ...extra
  }
});

const bundle = (current: Partial<ShopifyBilling["current"]> = {}) =>
  billing({
    path: "bundle",
    billedBy: "shopify",
    products: [
      {
        key: "basic_store",
        name: "Whatching Basic + Store",
        priceMonthly: 2998,
        currency: "INR",
        trialDays: 7
      },
      {
        key: "pro_store",
        name: "Whatching Pro + Store",
        priceMonthly: 4498,
        currency: "INR",
        trialDays: 7
      }
    ],
    current: {
      product: null,
      status: null,
      trialEndsAt: null,
      currentPeriodEnd: null,
      ...current
    },
    aiTokenPacks: [
      {
        id: "1m",
        label: "1M AI tokens",
        tokens: 1e6,
        price: 69,
        currency: "INR"
      }
    ]
  });

const renderApp = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ShopifyApp />
    </QueryClientProvider>
  );

/** Links other than the help line's email address. */
const websiteLinks = () =>
  screen
    .queryAllByRole("link")
    .filter((link) => !link.getAttribute("href")?.startsWith("mailto:"));

const openTab = (name: string) =>
  fireEvent.mouseDown(screen.getByRole("tab", { name }));

const fillLinkForm = () => {
  openTab("I already use Whatching");
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "owner@example.com" }
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "secret-password" }
  });
};

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getShopifyStore.mockResolvedValue(storeData());
  api.syncShopifyBilling.mockResolvedValue(billing());
  api.getShopifyStoreOrders.mockResolvedValue({
    status: "success",
    data: {
      page: 1,
      limit: 25,
      total: 1,
      orders: [
        {
          id: "o1",
          orderNumber: "1001",
          status: "paid",
          isCod: false,
          total: "500.00",
          currency: "INR",
          customerName: "Asha Rao",
          subscriberId: "s1",
          placedAt: new Date().toISOString(),
          cod: null,
          messages: [{ kind: "order_shipped", status: "delivered" }]
        }
      ]
    }
  });
});
afterEach(cleanup);

describe("Link screen", () => {
  it("connects only once the checkout box is ticked", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.linkShopify.mockResolvedValue(session(true));
    renderApp();

    expect(
      await screen.findByText("Connect your Whatching account")
    ).toBeTruthy();
    fillLinkForm();
    const connect = screen.getByRole("button", { name: "Connect" });
    expect((connect as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "My store's checkout tells customers they'll get order updates on WhatsApp."
      })
    );
    expect((connect as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(connect);

    await waitFor(() =>
      expect(api.linkShopify).toHaveBeenCalledWith({
        email: "owner@example.com",
        password: "secret-password",
        optInConfirmed: true
      })
    );
    // Linked: the store screens load.
    expect(await screen.findByRole("tab", { name: "Home" })).toBeTruthy();
  });

  it("has no link to the Whatching website", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    renderApp();
    await screen.findByText("Connect your Whatching account");
    openTab("I already use Whatching");
    expect(websiteLinks()).toEqual([]);
  });

  it("opens on I'm new, with the phone field on the store's country", async () => {
    api.openShopifySession.mockResolvedValue({
      status: "success",
      data: { shop: { ...shop, country: "US" }, link: null }
    });
    renderApp();
    await screen.findByText("Connect your Whatching account");
    expect(
      screen
        .getByRole("tab", { name: "I'm new to Whatching" })
        .getAttribute("data-state")
    ).toBe("active");
    expect(
      screen.getByText("You'll need a phone number for WhatsApp Business.")
    ).toBeTruthy();
    expect(screen.getByText("+1")).toBeTruthy();
    expect(screen.getByDisplayValue("US")).toBeTruthy();
  });

  it("fills in the shop owner's details, with no Confirm password", async () => {
    api.openShopifySession.mockResolvedValue({
      status: "success",
      data: {
        shop,
        link: null,
        signupPrefill: { email: "emma@example.com", name: "Emma Stone" }
      }
    });
    api.signupShopify.mockResolvedValue(session(true));
    renderApp();
    await screen.findByText("Connect your Whatching account");
    // How it works, and the checkout example.
    expect(screen.getByText("Connect your WhatsApp number")).toBeTruthy();
    expect(screen.getByText("Turn on order messages")).toBeTruthy();
    expect(
      screen.getByText("Buyers get their order updates on WhatsApp")
    ).toBeTruthy();
    expect(screen.getByText(/a line near the checkout button/)).toBeTruthy();
    // Everything stays editable.
    expect((screen.getByLabelText("Your name") as HTMLInputElement).value).toBe(
      "Emma Stone"
    );
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
      "emma@example.com"
    );
    expect(
      (screen.getByLabelText("Business name") as HTMLInputElement).value
    ).toBe("Whatching Test");
    expect(screen.queryByLabelText("Confirm password")).toBe(null);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    expect(password.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.type).toBe("text");

    fireEvent.change(screen.getByPlaceholderText("9876543210"), {
      target: { value: "9876543210" }
    });
    fireEvent.change(password, { target: { value: "secret-pass" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(api.signupShopify).toHaveBeenCalled());
    expect(api.signupShopify.mock.calls[0][0]).not.toHaveProperty(
      "passwordConfirm"
    );
    expect(api.signupShopify.mock.calls[0][0]).toMatchObject({
      name: "Emma Stone",
      email: "emma@example.com"
    });
  });

  it("fills the shop owner's email into the sign-in form too", async () => {
    api.openShopifySession.mockResolvedValue({
      status: "success",
      data: {
        shop,
        link: null,
        signupPrefill: { email: "emma@example.com", name: null }
      }
    });
    renderApp();
    await screen.findByText("Connect your Whatching account");
    expect((screen.getByLabelText("Your name") as HTMLInputElement).value).toBe(
      ""
    );
    openTab("I already use Whatching");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
      "emma@example.com"
    );
    expect(
      screen.getByText("Only the account's owner or an admin can connect.")
    ).toBeTruthy();
  });

  it("offers an email for help on every screen", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    renderApp();
    await screen.findByText("Connect your Whatching account");
    expect(
      screen
        .getByRole("link", { name: "hello@whatching.com" })
        .getAttribute("href")
    ).toBe("mailto:hello@whatching.com");
    expect(screen.getByText(/Need help\? Write to us at/)).toBeTruthy();
  });

  it("keeps India for the phone when Shopify sends no country", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    renderApp();
    await screen.findByText("Connect your Whatching account");
    expect(screen.getByText("+91")).toBeTruthy();
  });

  it("sends a new-password link from inside Shopify", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.forgotPassword.mockResolvedValue({ status: "success" });
    renderApp();
    await screen.findByText("Connect your Whatching account");
    fillLinkForm();
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    // The email typed to sign in is kept.
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
      "owner@example.com"
    );
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(
      await screen.findByText(
        "If that email has a Whatching account, we've sent a link to set a new password. Set it, then sign in here."
      )
    ).toBeTruthy();
    expect(api.forgotPassword).toHaveBeenCalledWith({
      email: "owner@example.com",
      from: "shopify"
    });
    expect(websiteLinks()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
  });

  it("links only the Terms and Privacy Policy on sign-up, in new tabs", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    renderApp();
    await screen.findByRole("tab", { name: "I'm new to Whatching" });
    openTab("I'm new to Whatching");
    expect(
      screen.getByText(/By creating an account you agree to our/)
    ).toBeTruthy();
    const links = websiteLinks();
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://www.whatching.com/terms",
      "https://www.whatching.com/privacy-policy"
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      "Terms",
      "Privacy Policy"
    ]);
    for (const link of links) {
      // A plain link would take the Shopify admin frame away.
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toContain("noopener");
    }
  });

  it("creates an account for someone new, then shows billing", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.signupShopify.mockResolvedValue({
      ...session(true),
      message: "Your Whatching account is ready."
    });
    api.getShopifyStore.mockResolvedValue(storeData({ enabledForPlan: false }));
    api.syncShopifyBilling.mockResolvedValue(bundle());
    renderApp();

    await screen.findByRole("tab", { name: "I'm new to Whatching" });
    openTab("I'm new to Whatching");
    // The store's name is the business name to start with.
    expect(
      (screen.getByLabelText("Business name") as HTMLInputElement).value
    ).toBe("Whatching Test");
    fireEvent.change(screen.getByLabelText("Your name"), {
      target: { value: "Asha Rao" }
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" }
    });
    fireEvent.change(screen.getByPlaceholderText("9876543210"), {
      target: { value: "9876543210" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret-pass" }
    });
    const create = screen.getByRole("button", { name: "Create account" });
    expect((create as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(create);

    await waitFor(() =>
      expect(api.signupShopify).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Asha Rao",
          email: "asha@example.com",
          countryIso: "IN",
          password: "secret-pass",
          businessName: "Whatching Test",
          optInConfirmed: true
        })
      )
    );
    expect(api.signupShopify.mock.calls[0][0].phoneNumber).toContain(
      "9876543210"
    );
    // No plan yet: the billing screen comes first.
    expect(await screen.findByText("Basic + Store")).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Billing" }).getAttribute("data-state")
    ).toBe("active");
  });

  it("sends someone who already has an account to sign in", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.signupShopify.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message:
            "An account with this email already exists. Choose “I already use Whatching” and sign in."
        }
      }
    });
    renderApp();

    await screen.findByRole("tab", { name: "I'm new to Whatching" });
    openTab("I'm new to Whatching");
    fireEvent.change(screen.getByLabelText("Your name"), {
      target: { value: "Asha Rao" }
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "asha@example.com" }
    });
    fireEvent.change(screen.getByPlaceholderText("9876543210"), {
      target: { value: "9876543210" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret-pass" }
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("button", { name: "Connect" })).toBeTruthy();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
      "asha@example.com"
    );
  });

  it("asks which workspace, then sends the same details with it", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.linkShopify
      .mockResolvedValueOnce({
        status: "success",
        data: {
          needsWorkspace: true,
          workspaces: [
            { id: "w1", name: "Acme" },
            { id: "w2", name: "Beta" }
          ]
        }
      })
      .mockResolvedValueOnce(session(true));
    renderApp();

    await screen.findByText("Connect your Whatching account");
    fillLinkForm();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    expect(
      await screen.findByText("Which workspace should this store use?")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Beta" }));
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() =>
      expect(api.linkShopify).toHaveBeenLastCalledWith({
        email: "owner@example.com",
        password: "secret-password",
        optInConfirmed: true,
        workspaceId: "w2"
      })
    );
  });

  it("asks before moving a workspace from another Shopify store", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    const switchAnswer = {
      status: "success",
      data: {
        needsStoreSwitch: true,
        workspace: { id: "w1", name: "Emma's Linen House" },
        currentStore: { name: "Emma's First Shop", billedThere: true }
      }
    };
    api.linkShopify
      .mockResolvedValueOnce(switchAnswer)
      .mockResolvedValueOnce(switchAnswer)
      .mockResolvedValueOnce(session(true));
    renderApp();

    await screen.findByText("Connect your Whatching account");
    fillLinkForm();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    expect(await screen.findByText("Connect this store instead?")).toBeTruthy();
    expect(
      screen.getByText(
        "Emma's Linen House is connected to Emma's First Shop. If you continue, Emma's First Shop stops getting order updates and this store is connected instead."
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Your Whatching plan on Emma's First Shop's Shopify bill is cancelled. You'll choose a plan for this store next."
      )
    ).toBeTruthy();

    // Cancel goes back to the form, with nothing sent.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Connect this store instead?")).toBe(null);
    expect(api.linkShopify).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    await screen.findByText("Connect this store instead?");

    fireEvent.click(screen.getByRole("button", { name: "Connect this store" }));
    await waitFor(() =>
      expect(api.linkShopify).toHaveBeenLastCalledWith({
        email: "owner@example.com",
        password: "secret-password",
        optInConfirmed: true,
        workspaceId: "w1",
        replaceStore: true
      })
    );
    await waitFor(() =>
      expect(screen.queryByText("Connect this store instead?")).toBe(null)
    );
  });

  it("leaves out the plan line when the old store didn't bill the plan", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.linkShopify.mockResolvedValueOnce({
      status: "success",
      data: {
        needsStoreSwitch: true,
        workspace: { id: "w1", name: "Acme" },
        currentStore: { name: "Old Shop", billedThere: false }
      }
    });
    renderApp();

    await screen.findByText("Connect your Whatching account");
    fillLinkForm();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    expect(await screen.findByText("Connect this store instead?")).toBeTruthy();
    expect(screen.queryByText(/Shopify bill is cancelled/)).toBe(null);
  });

  it("shows the reason a link was refused", async () => {
    api.openShopifySession.mockResolvedValue(session(false));
    api.linkShopify.mockRejectedValue({
      response: {
        status: 403,
        data: { message: "Please verify your email first." }
      }
    });
    renderApp();

    await screen.findByText("Connect your Whatching account");
    fillLinkForm();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText("Please verify your email first.")
    ).toBeTruthy();
  });

  it("explains when opened outside Shopify admin", async () => {
    api.openShopifySession.mockRejectedValue(new NotInShopifyError());
    renderApp();
    expect(
      await screen.findByText("Open Whatching from your Shopify admin.")
    ).toBeTruthy();
  });
});

describe("Store screens", () => {
  beforeEach(() => {
    api.openShopifySession.mockResolvedValue(session(true));
  });

  it("shows the status and the setup checklist on Home", async () => {
    renderApp();
    expect(await screen.findByText("Setup")).toBeTruthy();
    expect(screen.getByText("Connected")).toBeTruthy();
    expect(screen.getByText("Whatching account connected")).toBeTruthy();
    expect(
      screen.getByText("Linked to your Whatching account (Acme).")
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Connect WhatsApp on Whatching/ })
        .getAttribute("href")
    ).toBe(
      "https://app.whatching.example/overview?connectMeta=1&workspace=w1&from=shopify"
    );
    expect(
      screen.getByText("You'll sign in with the same email and password.")
    ).toBeTruthy();
    expect(screen.getByText("Message templates ready")).toBeTruthy();
    // No templates before WhatsApp is connected.
    expect(
      (
        screen.getByRole("button", {
          name: "Create ready-made templates"
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(screen.getByText("Connect WhatsApp first")).toBeTruthy();
    // Account, Plan, WhatsApp, Templates, in that order.
    const titles = [
      "Whatching account connected",
      "Plan chosen",
      "WhatsApp connected",
      "Message templates ready"
    ].map((title) => screen.getByText(title));
    titles
      .slice(1)
      .forEach((title, index) =>
        expect(
          titles[index].compareDocumentPosition(title) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
      );
    expect(
      screen.getByText("Your plan is on, so order messages can go out.")
    ).toBeTruthy();
    expect(screen.getByText("Phone number at checkout")).toBeTruthy();
    expect(
      screen.getByText(/set Shipping address phone number to Required/)
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Editing the checkout form options/ })
        .getAttribute("href")
    ).toContain("checkout-form-options#customer-contact-method");
    expect(
      screen.queryByText(/plan doesn’t include|plan doesn't include/)
    ).toBe(null);
  });

  it("waits with the test order until the steps above are done", async () => {
    renderApp();
    expect(
      await screen.findByText("Place a test order to yourself")
    ).toBeTruthy();
    expect(
      screen.getByText("Do this once the steps above are done.")
    ).toBeTruthy();
    expect(screen.queryByText(/Didn.t get it\?/)).toBe(null);
    expect(screen.queryByText(/All set/)).toBe(null);
    // One name line in the header: no "linked to" there.
    expect(screen.queryByText(/linked to the/)).toBe(null);
    // Unlink is a small link at the bottom now.
    expect(
      screen.getByRole("button", { name: "Unlink this store" })
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "hello@whatching.com" })
    ).toBeTruthy();
  });

  it("points to Orders when the test order is due, then says All set", async () => {
    api.getShopifyStore.mockResolvedValue(
      storeData({
        whatsappConnected: true,
        connection: connection({
          settings: {
            ...connection().settings,
            messages: {
              order_confirmed: {
                enabled: true,
                templateName: "store_order_confirmed",
                templateLanguage: "en"
              },
              cod_confirmation: { enabled: false },
              order_shipped: { enabled: false },
              order_cancelled: { enabled: false }
            }
          }
        })
      })
    );
    renderApp();
    expect(
      await screen.findByText(
        /Place an order in your store with your own WhatsApp number/
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "See Orders." }));
    expect(
      screen.getByRole("tab", { name: "Orders" }).getAttribute("data-state")
    ).toBe("active");
    cleanup();

    api.getShopifyStore.mockResolvedValue(
      storeData({
        whatsappConnected: true,
        orderMessageSent: true,
        connection: connection({
          settings: {
            ...connection().settings,
            messages: {
              order_confirmed: {
                enabled: true,
                templateName: "store_order_confirmed",
                templateLanguage: "en"
              },
              cod_confirmation: { enabled: false },
              order_shipped: { enabled: false },
              order_cancelled: { enabled: false }
            }
          }
        })
      })
    );
    renderApp();
    expect(
      await screen.findByText(
        "All set. Order messages now go out by themselves."
      )
    ).toBeTruthy();
    // The steps fold up under it.
    expect(screen.queryByText("Plan chosen")).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Show setup steps" }));
    expect(screen.getByText("Your first order message went out.")).toBeTruthy();
  });

  it("opens the ready-made templates inline, not in a pop-up", async () => {
    api.getShopifyStore.mockResolvedValue(
      storeData({ whatsappConnected: true })
    );
    renderApp();
    fireEvent.click(
      await screen.findByRole("button", { name: "Create ready-made templates" })
    );
    // The same picker as the Store page, inline (no pop-ups in Shopify).
    expect(screen.getByText("Ready-made templates")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBe(null);
  });

  it("opens on billing without a plan, and Home points back to it", async () => {
    api.getShopifyStore.mockResolvedValue(storeData({ enabledForPlan: false }));
    api.syncShopifyBilling.mockResolvedValue(bundle());
    renderApp();
    expect(await screen.findByText("Basic + Store")).toBeTruthy();

    openTab("Home");
    expect(
      await screen.findByText(
        "Order messages are paused until you choose a plan."
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Choose a plan" }));
    expect(
      screen.getByRole("tab", { name: "Billing" }).getAttribute("data-state")
    ).toBe("active");
  });

  it("after a reinstall stops the store early: Billing first, unused days, no end date", async () => {
    api.getShopifyStore.mockResolvedValue(storeData({ enabledForPlan: false }));
    const stopped = bundle({
      product: "basic_store",
      status: "CANCELLED",
      currentPeriodEnd: null
    });
    stopped.data.products = stopped.data.products.map((product) => ({
      ...product,
      trialDays: 3
    }));
    api.syncShopifyBilling.mockResolvedValue(stopped);
    renderApp();

    expect(await screen.findByText("Basic + Store")).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Billing" }).getAttribute("data-state")
    ).toBe("active");
    expect(screen.getAllByText("No charge for the first 3 days")).toHaveLength(
      2
    );
    expect(screen.queryByText(/until/)).toBe(null);

    openTab("Home");
    expect(
      await screen.findByText(
        "Order messages are paused until you choose a plan."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/until \d|until [A-Z]/)).toBe(null);
  });

  it("says Connect WhatsApp first in Order messages until it's connected", async () => {
    renderApp();
    await screen.findByText("Setup");
    openTab("Order messages");
    const readyMade = await screen.findByRole("button", {
      name: "Ready-made templates"
    });
    expect((readyMade as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getAllByText("Connect WhatsApp first").length
    ).toBeGreaterThan(1);
  });

  it("opens Home when coming back from approving a plan", async () => {
    window.history.replaceState(null, "", "/shopify?billing=return");
    api.getShopifyStore.mockResolvedValue(storeData({ enabledForPlan: false }));
    api.syncShopifyBilling.mockResolvedValue(bundle());
    renderApp();
    expect(await screen.findByText("Setup")).toBeTruthy();
    expect(
      screen.getByRole("tab", { name: "Home" }).getAttribute("data-state")
    ).toBe("active");
    window.history.replaceState(null, "", "/");
  });

  it("shows the Whatching account to sign in with on the website", async () => {
    api.getShopifyStore.mockResolvedValue(
      storeData({
        account: { email: "emma@example.com", emailConfirmed: true }
      })
    );
    renderApp();
    expect(await screen.findByText("Your Whatching account")).toBeTruthy();
    expect(screen.getByText("emma@example.com")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Open Whatching/ }).getAttribute("href")
    ).toBe("https://app.whatching.example/overview?from=shopify&workspace=w1");
  });

  it("asks to confirm the email first, and sends the link again", async () => {
    api.getShopifyStore.mockResolvedValue(
      storeData({
        account: { email: "emma@example.com", emailConfirmed: false }
      })
    );
    api.resendVerification.mockResolvedValue({ status: "success" });
    renderApp();
    expect(
      await screen.findByText(/Confirm your email to use the rest of Whatching/)
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Open Whatching/ })).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Send it again" }));
    expect(
      await screen.findByText("Sent. Check your inbox, and your spam folder.")
    ).toBeTruthy();
    expect(api.resendVerification).toHaveBeenCalledWith({
      email: "emma@example.com",
      from: "shopify"
    });
  });

  it("hides the account card without an account", async () => {
    renderApp();
    await screen.findByText("Setup");
    expect(screen.queryByText("Your Whatching account")).toBe(null);
  });

  it("words Order messages for Shopify, without order statuses", async () => {
    renderApp();
    await screen.findByText("Setup");
    openTab("Order messages");
    expect(await screen.findByText("Order shipped")).toBeTruthy();
    expect(
      screen.getByText("Sent when you mark the order fulfilled in Shopify.")
    ).toBeTruthy();
    expect(screen.queryByText("Send when an order is marked")).toBe(null);
    expect(screen.queryByText("Message for other order statuses")).toBe(null);
    // The same cards as the Store page: a preview per message.
    expect(screen.getAllByRole("switch").length).toBeGreaterThan(0);
  });

  it("opens ready-made templates inline from Order messages", async () => {
    api.getShopifyStore.mockResolvedValue(
      storeData({ whatsappConnected: true })
    );
    renderApp();
    await screen.findByText("Setup");
    openTab("Order messages");
    fireEvent.click(
      await screen.findByRole("button", { name: "Ready-made templates" })
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBe(null);
  });

  it("words Cash on delivery for Shopify, in Order messages", async () => {
    api.getShopifyStore.mockResolvedValue(
      storeData({
        features: {
          cartReminders: false,
          customStatuses: false,
          shippedStatusChoice: false,
          codAutoCancel: true,
          codPaymentNames: true,
          plugin: false
        }
      })
    );
    renderApp();
    await screen.findByText("Setup");
    expect(screen.queryByRole("tab", { name: "Cash on delivery" })).toBe(null);
    openTab("Order messages");
    expect(
      await screen.findByText(
        "Cancel the order in Shopify when the customer taps Cancel"
      )
    ).toBeTruthy();
    expect(
      screen.getByText(/Only orders that haven.t been fulfilled are cancelled/)
    ).toBeTruthy();
    expect(screen.getByText(/COD No Reply/)).toBeTruthy();
    expect(screen.getByText(/COD Not\s+Reached/)).toBeTruthy();
    expect(
      screen.getByText(/An order has one of these at a time\./)
    ).toBeTruthy();
    // Shopify's own cash on delivery always counts; other names can be added.
    expect(
      screen.getByText(/Other cash-on-delivery payment names/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByLabelText("Payment name")).toBeTruthy();
    expect(screen.queryByText("cod")).toBe(null);
  });

  it("lists orders with their messages, without chat links", async () => {
    renderApp();
    await screen.findByText("Setup");
    openTab("Orders");
    expect(await screen.findByText("#1001")).toBeTruthy();
    expect(screen.getByText("Asha Rao").tagName).toBe("SPAN");
    expect(screen.getByText("Order shipped")).toBeTruthy();
  });

  it("shows a COD check that never arrived, and a message still sending", async () => {
    api.getShopifyStoreOrders.mockResolvedValue({
      status: "success",
      data: {
        page: 1,
        limit: 25,
        total: 1,
        orders: [
          {
            id: "o2",
            orderNumber: "1002",
            status: "pending",
            isCod: true,
            total: "750.00",
            currency: "INR",
            customerName: "James Hall",
            subscriberId: "s2",
            placedAt: new Date().toISOString(),
            cod: { state: "not_reached" },
            messages: [{ kind: "cod_confirmation", status: "claimed" }]
          }
        ]
      }
    });
    renderApp();
    await screen.findByText("Setup");
    openTab("Orders");
    expect(await screen.findByText("#1002")).toBeTruthy();
    expect(screen.getByText("Couldn't reach on WhatsApp")).toBeTruthy();
    expect(screen.getAllByText(/Sending…/).length).toBeGreaterThan(0);
  });

  it("goes back to the Link screen when the store isn't linked", async () => {
    api.getShopifyStore.mockRejectedValue({
      response: { status: 409, data: { code: "not_linked" } }
    });
    renderApp();
    expect(
      await screen.findByText("Connect your Whatching account")
    ).toBeTruthy();
  });

  it("unlinks after an inline confirmation", async () => {
    api.unlinkShopify.mockResolvedValue(session(false));
    renderApp();
    await screen.findByText("Setup");
    fireEvent.click(screen.getByRole("button", { name: "Unlink this store" }));
    expect(
      screen.getByText(
        "Order messages will stop. Your order history is kept for 30 days in case you link the store again."
      )
    ).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBe(null);
    const buttons = screen.getAllByRole("button", { name: "Unlink" });
    fireEvent.click(buttons[buttons.length - 1]);
    expect(
      await screen.findByText("Connect your Whatching account")
    ).toBeTruthy();
    expect(api.unlinkShopify).toHaveBeenCalledTimes(1);
  });

  it("says unlinking also cancels the Shopify subscription", async () => {
    const paidUntil = inDays(20);
    const success = vi.spyOn(toast, "success");
    api.syncShopifyBilling.mockResolvedValue(
      bundle({
        product: "basic_store",
        status: "ACTIVE",
        currentPeriodEnd: paidUntil
      })
    );
    const unlinked = session(false);
    api.unlinkShopify.mockResolvedValue({
      ...unlinked,
      data: { ...unlinked.data, shopifyBilling: { cancelled: true, paidUntil } }
    });
    renderApp();
    await screen.findByText("Setup");
    await waitFor(() => expect(api.syncShopifyBilling).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Unlink this store" }));
    expect(
      await screen.findByText(
        `This also cancels your Shopify subscription. Everything keeps working until ${formatDate(paidUntil)}.`
      )
    ).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Unlink" });
    fireEvent.click(buttons[buttons.length - 1]);
    await screen.findByText("Connect your Whatching account");
    expect(success).toHaveBeenCalledWith(
      "This store is unlinked from Whatching.",
      expect.objectContaining({
        description: `Your Shopify subscription is cancelled. Everything keeps working until ${formatDate(paidUntil)}.`
      })
    );
    success.mockRestore();
  });

  it("keeps the store linked when Shopify can't stop the subscription", async () => {
    const message =
      "We couldn’t stop your Shopify subscription just now, so the store is still connected. Please try again in a moment.";
    api.unlinkShopify.mockRejectedValue({
      response: { status: 502, data: { message } }
    });
    renderApp();
    await screen.findByText("Setup");
    fireEvent.click(screen.getByRole("button", { name: "Unlink this store" }));
    // No Shopify subscription: no cancel line.
    expect(screen.queryByText(/This also cancels/)).toBe(null);
    const buttons = screen.getAllByRole("button", { name: "Unlink" });
    fireEvent.click(buttons[buttons.length - 1]);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText("Setup")).toBeTruthy();
  });
});

describe("Billing screen", () => {
  const open = vi.fn();
  beforeEach(() => {
    api.openShopifySession.mockResolvedValue(session(true));
    open.mockReset();
    vi.stubGlobal("open", open);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const openBilling = async () => {
    renderApp();
    await screen.findByText("Setup");
    openTab("Billing");
  };

  it("syncs with Shopify on open and offers both bundles with the trial", async () => {
    api.syncShopifyBilling.mockResolvedValue(bundle());
    api.subscribeShopifyBilling.mockResolvedValue({
      status: "success",
      data: { confirmationUrl: "https://admin.shopify.com/charges/1" }
    });
    await openBilling();

    expect(api.syncShopifyBilling).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Basic + Store")).toBeTruthy();
    expect(screen.getByText("Pro + Store")).toBeTruthy();
    expect(screen.getByText("₹2,998/month")).toBeTruthy();
    expect(screen.getByText("₹4,498/month")).toBeTruthy();
    expect(screen.getByText("₹69")).toBeTruthy();
    expect(screen.getAllByText("No charge for the first 7 days")).toHaveLength(
      2
    );
    expect(
      screen.getByText("Shopify adds any applicable taxes to its bill.")
    ).toBeTruthy();
    expect(screen.queryByText(/GST/)).toBe(null);

    fireEvent.click(screen.getAllByRole("button", { name: "Choose" })[1]);
    await waitFor(() =>
      expect(api.subscribeShopifyBilling).toHaveBeenCalledWith("pro_store")
    );
    // Shopify's approval page opens top-level, outside the admin iframe.
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "https://admin.shopify.com/charges/1",
        "_top"
      )
    );
  });

  it("shows prices in the currency Shopify bills the store in", async () => {
    const usd = bundle();
    usd.data.products = usd.data.products.map((product, index) => ({
      ...product,
      priceMonthly: index ? 48.33 : 32.21,
      currency: "USD"
    }));
    usd.data.aiTokenPacks = [
      { ...usd.data.aiTokenPacks[0], price: 0.74, currency: "USD" }
    ];
    api.syncShopifyBilling.mockResolvedValue(usd);
    await openBilling();

    expect(await screen.findByText("$32.21/month")).toBeTruthy();
    expect(screen.getByText("$48.33/month")).toBeTruthy();
    expect(screen.getByText("$0.74")).toBeTruthy();
    expect(screen.queryByText(/₹/)).toBe(null);
    expect(
      screen.getByText("Shopify adds any applicable taxes to its bill.")
    ).toBeTruthy();
  });

  it("marks the current bundle, offers Switch, and cancels after a confirmation", async () => {
    api.syncShopifyBilling.mockResolvedValue(
      bundle({
        product: "basic_store",
        status: "ACTIVE",
        currentPeriodEnd: "2026-12-28T10:00:00Z"
      })
    );
    api.cancelShopifyBilling.mockResolvedValue({
      status: "success",
      message: "Cancelled. Everything keeps working until 28 Dec 2026."
    });
    await openBilling();

    expect(await screen.findByText("Renews 28 Dec 2026")).toBeTruthy();
    expect(screen.getByText("Current plan")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Switch" })).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Cancel subscription" })
    );
    expect(
      screen.getByText("Everything keeps working until 28 Dec 2026.")
    ).toBeTruthy();
    expect(api.cancelShopifyBilling).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel subscription" })
    );
    await waitFor(() => expect(api.cancelShopifyBilling).toHaveBeenCalled());
  });

  it("offers only the Store add-on when the plan is billed by Whatching", async () => {
    api.syncShopifyBilling.mockResolvedValue(
      billing({
        path: "addon",
        products: [
          {
            key: "store_addon",
            name: "Whatching Store add-on",
            priceMonthly: 499,
            currency: "INR",
            trialDays: 0
          }
        ]
      })
    );
    await openBilling();
    expect(await screen.findByText("Store add-on")).toBeTruthy();
    expect(screen.getByText("₹499/month")).toBeTruthy();
    expect(
      screen.getByText("Your plan stays billed by Whatching.")
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
    expect(screen.queryByText("AI tokens")).toBe(null);
  });

  it("offers a cancelled bundle again while its paid time runs", async () => {
    const paidUntil = inDays(23);
    const data = bundle({
      product: "basic_store",
      status: "CANCELLED",
      currentPeriodEnd: paidUntil
    });
    data.data.products = data.data.products.map((product) => ({
      ...product,
      trialDays: 23
    }));
    api.syncShopifyBilling.mockResolvedValue(data);
    await openBilling();
    expect(
      await screen.findByText(`Cancelled, works until ${formatDate(paidUntil)}`)
    ).toBeTruthy();
    expect(screen.getAllByText("No charge for the first 23 days")).toHaveLength(
      2
    );
    expect(screen.getAllByRole("button", { name: "Choose" })).toHaveLength(2);
    expect(screen.queryByText("Current plan")).toBe(null);
    expect(screen.queryByRole("button", { name: "Cancel subscription" })).toBe(
      null
    );
  });

  it("offers a cancelled Store add-on as Add again", async () => {
    const paidUntil = inDays(9);
    api.syncShopifyBilling.mockResolvedValue(
      billing({
        path: "addon",
        products: [
          {
            key: "store_addon",
            name: "Whatching Store add-on",
            priceMonthly: 499,
            currency: "INR",
            trialDays: 9
          }
        ],
        current: {
          product: "store_addon",
          status: "CANCELLED",
          trialEndsAt: null,
          currentPeriodEnd: paidUntil
        }
      })
    );
    await openBilling();
    expect(
      await screen.findByText(`Cancelled, works until ${formatDate(paidUntil)}`)
    ).toBeTruthy();
    expect(screen.getByText("No charge for the first 9 days")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add again" })).toBeTruthy();
  });

  it("says a cancel in the free trial ends at the trial's end", async () => {
    const trialEndsAt = inDays(4);
    api.syncShopifyBilling.mockResolvedValue(
      bundle({
        product: "pro_store",
        status: "ACTIVE",
        trialEndsAt,
        // Shopify's period end during a trial: the first paid month's end.
        currentPeriodEnd: inDays(34)
      })
    );
    await openBilling();
    fireEvent.click(
      await screen.findByRole("button", { name: "Cancel subscription" })
    );
    expect(
      screen.getByText(
        `Everything keeps working until ${formatDate(trialEndsAt)}.`
      )
    ).toBeTruthy();
  });

  it("keeps showing a Store add-on that's on, with Cancel only while it's active", async () => {
    const addonOn = (status: string) =>
      billing({
        current: {
          product: "store_addon",
          status,
          trialEndsAt: null,
          currentPeriodEnd: "2026-12-28T10:00:00Z"
        }
      });
    api.syncShopifyBilling.mockResolvedValue(addonOn("ACTIVE"));
    await openBilling();
    expect(await screen.findByText("Renews 28 Dec 2026")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Cancel subscription" })
    ).toBeTruthy();
    cleanup();

    // Shopify cancels only active subscriptions; a frozen one ends unpaid.
    api.syncShopifyBilling.mockResolvedValue(addonOn("FROZEN"));
    await openBilling();
    expect(await screen.findByText("Paused by Shopify")).toBeTruthy();
    expect(screen.getByText("Store add-on")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel subscription" })).toBe(
      null
    );
  });

  it("says when the plan already includes the store", async () => {
    await openBilling();
    expect(
      await screen.findByText("Your plan already includes your store.")
    ).toBeTruthy();
  });

  it("warns when Shopify paused the subscription, and sells AI tokens through Shopify", async () => {
    api.syncShopifyBilling.mockResolvedValue(
      bundle({ product: "pro_store", status: "FROZEN" })
    );
    api.buyShopifyAiTokens.mockResolvedValue({
      status: "success",
      data: { confirmationUrl: "https://admin.shopify.com/charges/2" }
    });
    await openBilling();
    expect(
      await screen.findByText(
        "Your Shopify bill is unpaid, so Shopify has paused this subscription. Whatching keeps working for 3 days."
      )
    ).toBeTruthy();
    expect(screen.getByText("Paused by Shopify")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel subscription" })).toBe(
      null
    );

    fireEvent.click(screen.getByRole("button", { name: "Buy" }));
    await waitFor(() =>
      expect(api.buyShopifyAiTokens).toHaveBeenCalledWith("1m")
    );
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "https://admin.shopify.com/charges/2",
        "_top"
      )
    );
  });

  it("shows the API's reason when Shopify refuses a charge", async () => {
    api.syncShopifyBilling.mockResolvedValue(bundle());
    api.subscribeShopifyBilling.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message:
            "Whatching is available to stores billed in Indian rupees for now."
        }
      }
    });
    await openBilling();
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Choose" }))[0]
    );
    expect(
      await screen.findByText(
        "Whatching is available to stores billed in Indian rupees for now."
      )
    ).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
  });

  it("falls back to the saved billing when Shopify can't be read", async () => {
    api.syncShopifyBilling.mockRejectedValue({ response: { status: 502 } });
    api.getShopifyBilling.mockResolvedValue(bundle());
    await openBilling();
    expect(await screen.findByText("Basic + Store")).toBeTruthy();
    expect(api.getShopifyBilling).toHaveBeenCalled();
  });
});
