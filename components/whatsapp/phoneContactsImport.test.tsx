import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import {
  isPhoneContactsImportOff,
  showsPhoneContactsImport
} from "@/lib/phoneContactsImport";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (text: string) => toastSuccess(text),
    error: (text: string) => toastError(text)
  }
}));
vi.mock("next/router", () => ({
  useRouter: () => ({ push: vi.fn(), pathname: "/overview" })
}));

const number = (extra: Partial<WhatsAppPhoneNumber>): WhatsAppPhoneNumber => ({
  _id: "n1",
  id: "n1",
  orgId: "org-1",
  wabaId: "waba-1",
  phoneNumberId: "pn-1",
  displayPhoneNumber: "+91 98765 43210",
  status: "active",
  connectionStatus: "ready",
  isDefault: true,
  qualityRating: "GREEN",
  ...extra
});

const numbers: { list: WhatsAppPhoneNumber[] } = { list: [] };
const setPhoneContactsImport = vi.fn();
const refreshHealth = vi.fn();
const changeDisplayName = vi.fn();
const finishDisplayName = vi.fn();
const requestCoexistenceContactSync = vi.fn();
vi.mock("@/client-api/functions/organizations", () => ({
  getWhatsAppPhoneNumbers: () =>
    Promise.resolve({
      status: "success",
      data: {
        planLimit: 3,
        activeCount: numbers.list.length,
        remainingActiveSlots: 1,
        nextReplacementAllowedAt: null,
        phoneNumbers: numbers.list
      }
    }),
  setPhoneContactsImport: (args: unknown) => setPhoneContactsImport(args),
  requestCoexistenceContactSync: (args: unknown) =>
    requestCoexistenceContactSync(args),
  activateWhatsAppPhoneNumber: vi.fn(),
  deactivateWhatsAppPhoneNumber: vi.fn(),
  replaceWhatsAppPhoneNumber: vi.fn(),
  setDefaultWhatsAppPhoneNumber: vi.fn(),
  syncWhatsAppPhoneNumbers: vi.fn(),
  refreshWhatsAppNumberHealth: (id: string) => refreshHealth(id),
  changeWhatsAppDisplayName: (args: unknown) => changeDisplayName(args),
  finishWhatsAppDisplayName: (args: unknown) => finishDisplayName(args)
}));

const access = { numbers: true, contacts: true };
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: (permission: string) =>
      permission === "whatsapp_numbers:manage"
        ? access.numbers
        : permission === "contacts:manage"
          ? access.contacts
          : true,
    isOwner: access.numbers,
    isOwnerOrAdmin: access.numbers,
    isLoading: false,
    permissionSchema: null
  })
}));
vi.mock("@/hooks/useLiveFlows", () => ({
  useLiveFlows: () => ({ effectiveCanvasFor: () => null })
}));
vi.mock("@/stores/organizationStore", () => ({
  useOrganizationStore: (
    selector: (state: {
      activeOrganization: { _id: string; subscriptionStatus: string };
    }) => unknown
  ) =>
    selector({
      activeOrganization: { _id: "org-1", subscriptionStatus: "active" }
    })
}));

const { default: WhatsAppNumbersPanel } = await import(
  "@/components/whatsapp/WhatsAppNumbersPanel"
);

const LABEL = "Import contacts saved on your phone";
const onReconnect = vi.fn();

const renderPanel = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <WhatsAppNumbersPanel onAddNumber={vi.fn()} onReconnect={onReconnect} />
    </QueryClientProvider>
  );

beforeEach(() => {
  access.numbers = true;
  access.contacts = true;
  refreshHealth.mockResolvedValue({ status: "success", data: {} });
  setPhoneContactsImport.mockResolvedValue({
    status: "success",
    data: { phoneNumber: number({}) }
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("importing contacts saved on the phone", () => {
  it("is shown only for numbers linked to the WhatsApp Business app", () => {
    expect(
      showsPhoneContactsImport({
        coexistenceEnabled: true,
        phoneContactsImport: false
      })
    ).toBe(true);
    expect(
      showsPhoneContactsImport({
        coexistenceEnabled: false,
        phoneContactsImport: false
      })
    ).toBe(false);
    // An older backend without the field: no switch.
    expect(showsPhoneContactsImport({ coexistenceEnabled: true })).toBe(false);
    // ...and nothing counts as turned off.
    expect(isPhoneContactsImportOff({})).toBe(false);
    expect(isPhoneContactsImportOff({ phoneContactsImport: false })).toBe(true);
  });

  it("puts one switch on each linked number, with plain help text", async () => {
    numbers.list = [
      number({ coexistenceEnabled: true, phoneContactsImport: true }),
      number({
        _id: "n2",
        id: "n2",
        displayPhoneNumber: "+91 90000 00002",
        isDefault: false
      }),
      number({
        _id: "n3",
        id: "n3",
        displayPhoneNumber: "+91 90000 00003",
        isDefault: false,
        coexistenceEnabled: true
      })
    ];
    renderPanel();
    expect(await screen.findByText("+91 90000 00003")).toBeTruthy();
    const switches = screen.getAllByRole("switch", { name: LABEL });
    expect(switches).toHaveLength(1);
    expect(switches[0].getAttribute("aria-checked")).toBe("true");
    expect(
      screen.getByText(
        "They join your sending list and count toward your plan."
      )
    ).toBeTruthy();
  });

  it("asks before turning it off", async () => {
    numbers.list = [
      number({ coexistenceEnabled: true, phoneContactsImport: true })
    ];
    renderPanel();
    fireEvent.click(await screen.findByRole("switch", { name: LABEL }));
    expect(
      screen.getByText(
        "New contacts you save on your phone won't be added to Whatching. Contacts already here stay. If you turn it back on later, only new changes come in."
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(setPhoneContactsImport).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("switch", { name: LABEL }));
    expect(screen.getByText("Stop importing phone contacts?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stop importing" }));
    await waitFor(() =>
      expect(setPhoneContactsImport).toHaveBeenCalledWith({
        phoneNumberRecordId: "n1",
        enabled: false
      })
    );
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Phone contacts are no longer imported."
      )
    );
  });

  it("turns it back on straight away, and shows the API's reason on failure", async () => {
    numbers.list = [
      number({ coexistenceEnabled: true, phoneContactsImport: false })
    ];
    renderPanel();
    const toggle = await screen.findByRole("switch", { name: LABEL });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.queryByText("Stop importing phone contacts?")).toBe(null);
    await waitFor(() =>
      expect(setPhoneContactsImport).toHaveBeenCalledWith({
        phoneNumberRecordId: "n1",
        enabled: true
      })
    );
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Phone contacts will be imported again."
      )
    );

    setPhoneContactsImport.mockRejectedValue({
      response: {
        status: 400,
        data: {
          message:
            "This number isn't linked to the WhatsApp Business app, so there are no phone contacts to import."
        }
      }
    });
    fireEvent.click(screen.getByRole("switch", { name: LABEL }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "This number isn't linked to the WhatsApp Business app, so there are no phone contacts to import."
      )
    );
  });

  it("is locked without both numbers and contacts access", async () => {
    access.contacts = false;
    numbers.list = [
      number({ coexistenceEnabled: true, phoneContactsImport: true })
    ];
    renderPanel();
    const toggle = await screen.findByRole("switch", { name: LABEL });
    expect((toggle as HTMLButtonElement).disabled).toBe(true);
    fireEvent.focus(toggle.parentElement as HTMLElement);
    expect(
      (await screen.findAllByText("You need contacts:manage access")).length
    ).toBeGreaterThan(0);
    fireEvent.click(toggle);
    expect(setPhoneContactsImport).not.toHaveBeenCalled();
  });
});

describe("a number also used in the WhatsApp Business app", () => {
  const appNumber = (extra: Partial<WhatsAppPhoneNumber> = {}) =>
    number({
      coexistenceEnabled: true,
      coexistenceStatus: "enabled",
      phoneContactsImport: true,
      ...extra
    });

  it("says so, says how the import went, and gives the 14-day tip", async () => {
    numbers.list = [
      appNumber({
        phoneContactsImportState: {
          status: "done",
          canStart: false,
          importedCount: 1204,
          lastAt: "2026-12-08T10:00:00.000Z"
        }
      })
    ];
    renderPanel();
    expect(
      (await screen.findAllByText("WhatsApp Business app")).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(
        "Brought in 1,204 contacts from your phone on 8 Dec. New contacts you save on your phone come in by themselves."
      )
    ).toBeTruthy();
    expect(
      screen.getByText(/WhatsApp unlinks the number after about 14 days/)
    ).toBeTruthy();
  });

  it("offers Try now while Meta hasn't started, and shows its answer", async () => {
    requestCoexistenceContactSync.mockResolvedValue({
      message: "We asked Meta for the contacts on your phone."
    });
    numbers.list = [
      appNumber({
        phoneContactsImportState: {
          status: "retrying",
          canStart: true,
          importedCount: 0,
          windowEndsAt: "2026-12-08T11:00:00.000Z"
        }
      })
    ];
    renderPanel();
    expect(
      await screen.findByText(
        /Couldn't start bringing in your phone contacts yet/
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try now" }));
    await waitFor(() =>
      expect(requestCoexistenceContactSync).toHaveBeenCalledWith({
        phoneNumberRecordId: "n1"
      })
    );
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "We asked Meta for the contacts on your phone."
      )
    );
  });

  it("shows Unlinked with the reason and Connect again, without the switch", async () => {
    numbers.list = [
      appNumber({
        coexistenceStatus: "disconnected",
        activeAlerts: [
          {
            code: "COEXISTENCE_DISCONNECTED",
            severity: "critical",
            message:
              "Meta unlinked this number from Whatching because the WhatsApp Business app on your phone wasn't opened for about 14 days. Open the app on your phone, then connect the number again."
          }
        ]
      })
    ];
    renderPanel();
    expect(await screen.findAllByText("Unlinked")).toHaveLength(2);
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.getByText(/wasn't opened for about 14 days/)).toBeTruthy();
    expect(screen.queryByRole("switch", { name: LABEL })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Connect again" }));
    expect(onReconnect).toHaveBeenCalled();
  });
});

describe("WhatsApp's health for each number", () => {
  it("reads it again on the visit and says when WhatsApp limits a number", async () => {
    numbers.list = [
      number({
        health: {
          state: "limited",
          text: "WhatsApp is limiting this number.",
          details: ["Too many people blocked your messages this week."]
        }
      })
    ];
    renderPanel();
    expect(
      await screen.findByText("WhatsApp is limiting this number.")
    ).toBeTruthy();
    expect(
      screen.getByText("Too many people blocked your messages this week.")
    ).toBeTruthy();
    await waitFor(() => expect(refreshHealth).toHaveBeenCalledWith("n1"));
    expect(refreshHealth).toHaveBeenCalledTimes(1);
  });
});

const name = (extra: Partial<NonNullable<WhatsAppPhoneNumber["name"]>>) => ({
  current: "Linen House",
  status: "APPROVED",
  statusText: "Approved",
  requested: null,
  requestedStatus: null,
  finishBy: null,
  finishExpired: false,
  canChange: true,
  cannotChangeText: null,
  ...extra
});

// Rarer actions sit in each card's More menu.
const openMore = async (index = 0) =>
  fireEvent.pointerDown(
    (await screen.findAllByRole("button", { name: /^More for / }))[index],
    { button: 0, ctrlKey: false }
  );

describe("a number's display name", () => {
  it("sends a new name for WhatsApp's review", async () => {
    changeDisplayName.mockResolvedValue({ status: "success", data: {} });
    numbers.list = [number({ name: name({}) })];
    renderPanel();
    await openMore();
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Change name" })
    );
    const input = screen.getByLabelText("New name");
    fireEvent.change(input, { target: { value: "Linen House India" } });
    expect(
      screen.getByText(
        "WhatsApp reviews the new name. It must match your business. Up to 10 changes in 30 days."
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Send for review"));
    await waitFor(() =>
      expect(changeDisplayName).toHaveBeenCalledWith({
        phoneNumberRecordId: "n1",
        name: "Linen House India"
      })
    );
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith("Sent to WhatsApp for review.")
    );
  });

  it("says a change is waiting for review, without the button", async () => {
    numbers.list = [
      number({
        name: name({ requested: "Linen", requestedStatus: "PENDING_REVIEW" })
      })
    ];
    renderPanel();
    expect(
      await screen.findByText("“Linen” is waiting for WhatsApp's review.")
    ).toBeTruthy();
    expect(screen.queryByText("Change name")).toBeNull();
  });

  it("finishes an approved name with the PIN", async () => {
    finishDisplayName.mockResolvedValue({ status: "success", data: {} });
    numbers.list = [
      number({
        name: name({
          requested: "Linen House India",
          requestedStatus: "APPROVED",
          finishBy: "2026-12-12T10:00:00.000Z"
        })
      })
    ];
    renderPanel();
    expect(
      await screen.findByText(
        "WhatsApp approved your new name “Linen House India”. Finish by 12 Dec."
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    const pin = screen.getByLabelText(
      "Your number's 6-digit PIN (two-step verification)"
    );
    fireEvent.change(pin, { target: { value: "12a34567" } });
    expect((pin as HTMLInputElement).value).toBe("123456");
    const dialogButtons = screen.getAllByRole("button", { name: "Finish" });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);
    await waitFor(() =>
      expect(finishDisplayName).toHaveBeenCalledWith({
        phoneNumberRecordId: "n1",
        pin: "123456"
      })
    );
  });

  it("explains why an app number's name can't change here", async () => {
    numbers.list = [
      number({
        coexistenceEnabled: true,
        name: name({
          canChange: false,
          cannotChangeText:
            "Change this name in the WhatsApp Business app on your phone."
        })
      })
    ];
    renderPanel();
    await openMore();
    // In the menu, as a greyed-out Change name with the reason under it.
    expect(
      await screen.findByText(
        "Change this name in the WhatsApp Business app on your phone."
      )
    ).toBeTruthy();
    expect(
      screen
        .getByRole("menuitem", { name: /Change name/ })
        .getAttribute("data-disabled")
    ).not.toBeNull();
  });
});
