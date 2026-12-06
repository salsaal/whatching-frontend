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
  activateWhatsAppPhoneNumber: vi.fn(),
  deactivateWhatsAppPhoneNumber: vi.fn(),
  replaceWhatsAppPhoneNumber: vi.fn(),
  setDefaultWhatsAppPhoneNumber: vi.fn(),
  syncWhatsAppPhoneNumbers: vi.fn()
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

const renderPanel = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <WhatsAppNumbersPanel onAddNumber={vi.fn()} />
    </QueryClientProvider>
  );

beforeEach(() => {
  access.numbers = true;
  access.contacts = true;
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
        "Contacts you save in the WhatsApp Business app are added to Whatching. Turn this off to stop. Messages you send from the phone still show in your inbox."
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
