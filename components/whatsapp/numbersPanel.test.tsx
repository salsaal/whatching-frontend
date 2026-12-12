import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (text: string) => toastSuccess(text),
    error: (text: string) => toastError(text),
    info: vi.fn(),
    warning: vi.fn()
  }
}));
const router = { push: vi.fn(), pathname: "/broadcasts" };
vi.mock("next/router", () => ({ useRouter: () => router }));

const number = (extra: Partial<WhatsAppPhoneNumber>): WhatsAppPhoneNumber => ({
  _id: "n1",
  id: "n1",
  orgId: "org-1",
  wabaId: "waba-1",
  phoneNumberId: "pn-123456789",
  displayPhoneNumber: "+91 98765 43210",
  verifiedName: "Asha Stores",
  status: "active",
  connectionStatus: "ready",
  isDefault: true,
  qualityRating: "GREEN",
  ...extra
});

const numbers: { list: WhatsAppPhoneNumber[]; fail: boolean } = {
  list: [],
  fail: false
};
const getNumbers = vi.fn();
const replaceNumber = vi.fn();
const setDefault = vi.fn();
const testReadiness = vi.fn();
vi.mock("@/client-api/functions/organizations", () => ({
  getWhatsAppPhoneNumbers: () => getNumbers(),
  replaceWhatsAppPhoneNumber: (id: string) => replaceNumber(id),
  setDefaultWhatsAppPhoneNumber: (id: string) => setDefault(id),
  activateWhatsAppPhoneNumber: vi.fn(),
  deactivateWhatsAppPhoneNumber: vi.fn(),
  syncWhatsAppPhoneNumbers: vi.fn(),
  refreshWhatsAppNumberHealth: () => Promise.resolve({}),
  setPhoneContactsImport: vi.fn(),
  requestCoexistenceContactSync: vi.fn(),
  changeWhatsAppDisplayName: vi.fn(),
  finishWhatsAppDisplayName: vi.fn(),
  getWhatsAppOutboundReadiness: () =>
    Promise.resolve({ data: { blocker: null } }),
  testWhatsAppOutboundReadiness: (id: string) => testReadiness(id)
}));

// Owner by default; each test can narrow it.
const access = {
  role: "owner" as "owner" | "agent",
  grants: new Set([
    "whatsapp_numbers:view",
    "whatsapp_numbers:manage",
    "templates:manage",
    "contacts:manage",
    "flows:manage"
  ])
};
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    role: access.role,
    can: (permission: string) => access.grants.has(permission),
    isOwner: access.role === "owner",
    isOwnerOrAdmin: access.role === "owner",
    isLoading: false,
    permissionSchema: null
  })
}));
vi.mock("@/hooks/useLiveFlows", () => ({
  useLiveFlows: () => ({ effectiveCanvasFor: () => null })
}));
const setSelected = vi.fn();
vi.mock("@/stores/organizationStore", () => ({
  useOrganizationStore: (selector: (state: unknown) => unknown) =>
    selector({
      activeOrganization: { _id: "org-1", subscriptionStatus: "active" },
      selectedWhatsAppPhoneNumberByOrg: {},
      setSelectedWhatsAppPhoneNumber: setSelected
    })
}));

const { default: WhatsAppNumbersPanel } = await import(
  "@/components/whatsapp/WhatsAppNumbersPanel"
);
const { WhatsAppNumberSwitcher } = await import(
  "@/components/whatsapp/WhatsAppNumberSwitcher"
);
const { PaymentBlockedCallout } = await import(
  "@/components/whatsapp/PaymentBlockedCallout"
);
const { default: ManualConnectDialog } = await import(
  "@/components/whatsapp/ManualConnectDialog"
);

const wrap = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {ui}
    </QueryClientProvider>
  );

const renderPanel = () =>
  wrap(<WhatsAppNumbersPanel onAddNumber={vi.fn()} onReconnect={vi.fn()} />);

beforeEach(() => {
  numbers.list = [number({})];
  numbers.fail = false;
  access.role = "owner";
  access.grants = new Set([
    "whatsapp_numbers:view",
    "whatsapp_numbers:manage",
    "templates:manage",
    "contacts:manage",
    "flows:manage"
  ]);
  getNumbers.mockImplementation(() =>
    numbers.fail
      ? Promise.reject(new Error("offline"))
      : Promise.resolve({
          status: "success",
          data: {
            planLimit: 1,
            activeCount: numbers.list.filter((n) => n.status === "active")
              .length,
            remainingActiveSlots: 0,
            nextReplacementAllowedAt: null,
            phoneNumbers: numbers.list
          }
        })
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// Rarer actions sit in each card's More menu.
const openMore = async (index = 0) =>
  fireEvent.pointerDown(
    (await screen.findAllByRole("button", { name: /^More for / }))[index],
    { button: 0, ctrlKey: false }
  );

describe("replacing a number", () => {
  it("asks first, says messages stop, and waits for the request", async () => {
    let finish: (value: unknown) => void = () => undefined;
    replaceNumber.mockImplementation(
      () => new Promise((resolve) => (finish = resolve))
    );
    renderPanel();
    await openMore();
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Replace number" })
    );
    expect(replaceNumber).not.toHaveBeenCalled();

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(/stops sending and receiving/)
    ).toBeTruthy();
    expect(
      within(dialog).getByText(
        /only active number, so WhatsApp messages stop until the new number is connected/
      )
    ).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Replace number" })
    );
    await waitFor(() => expect(replaceNumber).toHaveBeenCalledWith("n1"));
    // Still open while the request runs.
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    finish({ status: "success" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(toastSuccess).toHaveBeenCalledWith(
      expect.stringContaining("connect the new one")
    );
  });

  it("doesn't say WhatsApp stops when another number is active", async () => {
    numbers.list = [
      number({}),
      number({ _id: "n2", id: "n2", phoneNumberId: "pn-2", isDefault: false })
    ];
    renderPanel();
    await openMore(0);
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Replace number" })
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).queryByText(/only active number/)).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(replaceNumber).not.toHaveBeenCalled();
  });
});

describe("number actions follow what each person can do", () => {
  it("an owner sees refresh, add and replace", async () => {
    getNumbers.mockResolvedValueOnce({
      status: "success",
      data: {
        planLimit: 3,
        activeCount: 1,
        remainingActiveSlots: 2,
        nextReplacementAllowedAt: null,
        phoneNumbers: numbers.list
      }
    });
    renderPanel();
    expect(
      await screen.findByRole("button", { name: "Add WhatsApp number" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Refresh numbers/ })
    ).toBeTruthy();
    await openMore();
    expect(
      await screen.findByRole("menuitem", { name: "Replace number" })
    ).toBeTruthy();
  });

  it("an agent who can manage numbers can't add or replace", async () => {
    access.role = "agent";
    numbers.list = [
      number({}),
      number({ _id: "n2", id: "n2", phoneNumberId: "pn-2", isDefault: false })
    ];
    renderPanel();
    expect(
      await screen.findByRole("button", { name: /Make default/ })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Refresh numbers/ })
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Add WhatsApp number" })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Replace number" })).toBeNull();
  });

  it("someone who can only view sees no actions", async () => {
    access.role = "agent";
    access.grants = new Set(["whatsapp_numbers:view"]);
    numbers.list = [
      number({}),
      number({ _id: "n2", id: "n2", phoneNumberId: "pn-2", isDefault: false })
    ];
    renderPanel();
    await screen.findAllByText("+91 98765 43210");
    expect(
      screen.queryByRole("button", { name: /Refresh numbers/ })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /Make default/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Replace number" })).toBeNull();
  });

  it("only the owner gets Connect again on an unlinked number", async () => {
    access.role = "agent";
    numbers.list = [
      number({ coexistenceEnabled: true, coexistenceStatus: "disconnected" })
    ];
    renderPanel();
    expect(
      await screen.findByText("The workspace owner can connect it again.")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Connect again" })).toBeNull();
  });
});

describe("plain words on the numbers list", () => {
  it("says what a status means and never shows the internal id", async () => {
    numbers.list = [
      number({
        status: "plan_locked",
        displayPhoneNumber: undefined,
        verifiedName: undefined
      })
    ];
    renderPanel();
    expect(await screen.findByText("Over your plan's limit")).toBeTruthy();
    expect(screen.getByText("WhatsApp number")).toBeTruthy();
    expect(screen.queryByText(/pn-123456789/)).toBeNull();
    expect(screen.queryByText(/plan locked/i)).toBeNull();
  });

  it("a failed load shows an error with Try again, not an empty list", async () => {
    numbers.fail = true;
    renderPanel();
    expect(
      await screen.findByText("Couldn't load your WhatsApp numbers.")
    ).toBeTruthy();
    expect(
      screen.queryByText(/No WhatsApp numbers have been connected/)
    ).toBeNull();

    numbers.fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("+91 98765 43210")).toBeTruthy();
  });
});

describe("payment needed on a number", () => {
  const blocked = number({
    activeAlerts: [
      { code: "META_PAYMENT_BLOCKED", message: "raw" }
    ] as WhatsAppPhoneNumber["activeAlerts"]
  });

  it("offers Check again to owners, in plain words", () => {
    wrap(<PaymentBlockedCallout number={blocked} />);
    expect(screen.getByRole("button", { name: /Check again/ })).toBeTruthy();
    expect(screen.queryByText(/WhatsApp Business Account/)).toBeNull();
  });

  it("hides Check again from agents", () => {
    access.role = "agent";
    wrap(<PaymentBlockedCallout number={blocked} />);
    expect(screen.queryByRole("button", { name: /Check again/ })).toBeNull();
  });
});

describe("Manage numbers in the number switcher", () => {
  it("opens the numbers list and never picks it as a number", async () => {
    const onValueChange = vi.fn();
    wrap(
      <WhatsAppNumberSwitcher
        showManage
        value="all"
        onValueChange={onValueChange}
      />
    );
    const trigger = await screen.findByRole("combobox");
    await waitFor(() =>
      expect(trigger.hasAttribute("data-disabled")).toBe(false)
    );
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(
      await screen.findByRole("option", { name: /Manage numbers/ })
    );

    expect(router.push).toHaveBeenCalledWith("/overview#whatsapp-numbers");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(setSelected).not.toHaveBeenCalledWith("org-1", "__manage__");
  });
});

describe("connecting a number by hand", () => {
  it("forgets the pasted token when the dialog closes", () => {
    const { rerender } = render(
      <ManualConnectDialog
        open
        isSaving={false}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    );
    const token = screen.getByPlaceholderText("EAAG...") as HTMLTextAreaElement;
    fireEvent.change(token, { target: { value: "secret-token" } });
    expect(token.value).toBe("secret-token");

    rerender(
      <ManualConnectDialog
        open={false}
        isSaving={false}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    );
    rerender(
      <ManualConnectDialog
        open
        isSaving={false}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    );
    expect(
      (screen.getByPlaceholderText("EAAG...") as HTMLTextAreaElement).value
    ).toBe("");
  });
});
