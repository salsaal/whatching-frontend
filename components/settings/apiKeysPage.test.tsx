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

// Settings → API keys.

vi.mock("next/router", () => ({
  useRouter: () => ({
    pathname: "/settings/api-keys",
    query: {},
    push: vi.fn()
  })
}));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));
const member = vi.hoisted(() => ({ isOwnerOrAdmin: true }));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    isOwnerOrAdmin: member.isOwnerOrAdmin,
    isLoading: false
  })
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => (
    <a href="https://whatching.test/plans">{children}</a>
  )
}));
const api = vi.hoisted(() => ({
  listApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
  setUpLoginCodeTemplate: vi.fn()
}));
vi.mock("@/client-api/functions/apiKeys", () => api);
const templatesApi = vi.hoisted(() => ({ getAllTemplates: vi.fn() }));
// The login code status comes from /api-keys now, never the Templates list.
vi.mock("@/client-api/functions/templates", () => templatesApi);

const { default: ApiKeysPage } = await import("@/pages/settings/api-keys");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const keyRecord = {
  id: "k1",
  name: "Website",
  prefix: "wk_live_a1b2",
  createdAt: "2026-12-01T00:00:00.000Z",
  createdBy: { id: "u1", name: "Zak" },
  lastUsedAt: null,
  revokedAt: null
};

const renderPage = () =>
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
      <ApiKeysPage />
    </QueryClientProvider>
  );

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  member.isOwnerOrAdmin = true;
  templatesApi.getAllTemplates.mockResolvedValue({
    data: { templates: [] }
  });
  useOrganizationStore.setState({
    activeOrganization: { _id: "org", name: "Linen House" }
  } as never);
});
afterEach(cleanup);

describe("the API keys page", () => {
  it("asks agents to talk to an owner or admin", () => {
    member.isOwnerOrAdmin = false;
    renderPage();
    expect(screen.getByText(/don.t have access to API keys/)).toBeTruthy();
    expect(api.listApiKeys).not.toHaveBeenCalled();
  });

  it("offers the Pro plan, with no key list, when the plan has no API", async () => {
    api.listApiKeys.mockResolvedValue({
      data: { enabledForPlan: false, keys: [] }
    });
    renderPage();
    expect(
      await screen.findByText("The API is part of the Pro plan")
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Upgrade" })).toBeTruthy();
    expect(screen.queryByText("New key")).toBe(null);
  });

  it("lists live keys, not deleted ones", async () => {
    api.listApiKeys.mockResolvedValue({
      data: {
        enabledForPlan: true,
        keys: [
          keyRecord,
          {
            ...keyRecord,
            id: "k2",
            name: "Old shop",
            revokedAt: "2026-12-05T00:00:00.000Z"
          }
        ]
      }
    });
    renderPage();
    expect(await screen.findByText("Website")).toBeTruthy();
    expect(screen.getByText("wk_live_a1b2…")).toBeTruthy();
    expect(screen.getByText(/Never used/)).toBeTruthy();
    expect(screen.queryByText("Old shop")).toBe(null);
    expect(await screen.findByText("Not set up")).toBeTruthy();
  });

  it("shows a new key once, and closes only on I've copied it", async () => {
    api.listApiKeys.mockResolvedValue({
      data: { enabledForPlan: true, keys: [] }
    });
    api.createApiKey.mockResolvedValue({
      data: { key: "wk_live_secret123", apiKey: { ...keyRecord } }
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /New key/ }));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Website" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Make key" }));
    await waitFor(() =>
      expect(api.createApiKey.mock.calls[0][0]).toBe("Website")
    );
    expect(
      (await screen.findByLabelText("Your new key")).getAttribute("value")
    ).toBe("wk_live_secret123");
    expect(
      screen.getByText(
        /Copy this key now. For your safety we won't show it again./
      )
    ).toBeTruthy();
    fireEvent.keyDown(document.activeElement || document.body, {
      key: "Escape"
    });
    expect(screen.getByLabelText("Your new key")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "I've copied it" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Your new key")).toBe(null)
    );
  });

  it("sets up login codes, working 10 minutes unless chosen otherwise", async () => {
    api.listApiKeys.mockResolvedValue({
      data: { enabledForPlan: true, keys: [keyRecord] }
    });
    api.setUpLoginCodeTemplate.mockResolvedValue({
      message: "Sent to WhatsApp for approval.",
      data: { template: null }
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: /Set up login codes/ })
    );
    await waitFor(() =>
      expect(api.setUpLoginCodeTemplate.mock.calls[0][0]).toBe(10)
    );
  });

  it("deletes a key after saying apps using it stop working", async () => {
    api.listApiKeys.mockResolvedValue({
      data: { enabledForPlan: true, keys: [keyRecord] }
    });
    api.deleteApiKey.mockResolvedValue({ status: "success" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Delete/ }));
    expect(
      screen.getByText("Apps using this key stop working right away.")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete key" }));
    await waitFor(() => expect(api.deleteApiKey.mock.calls[0][0]).toBe("k1"));
  });

  it("keeps old keys deletable after a downgrade", async () => {
    api.listApiKeys.mockResolvedValue({
      data: { enabledForPlan: false, keys: [keyRecord] }
    });
    api.deleteApiKey.mockResolvedValue({ status: "success" });
    renderPage();
    expect(
      await screen.findByText(/Your keys below don.t work on your current plan/)
    ).toBeTruthy();
    expect(screen.getByText("Website")).toBeTruthy();
    expect(screen.queryByText("New key")).toBe(null);
    expect(screen.queryByText("Login codes")).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: /Delete/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete key" }));
    await waitFor(() => expect(api.deleteApiKey.mock.calls[0][0]).toBe("k1"));
  });

  it("says why WhatsApp rejected the login codes", async () => {
    api.listApiKeys.mockResolvedValue({
      data: {
        enabledForPlan: true,
        keys: [keyRecord],
        loginCodeTemplates: [
          {
            name: "whatching_login_code",
            language: "en",
            status: "REJECTED",
            rejectionReason: "INVALID_FORMAT",
            wabaId: "w1"
          }
        ]
      }
    });
    renderPage();
    expect(await screen.findByText("Rejected by WhatsApp")).toBeTruthy();
    expect(
      screen.getByText("The message's format wasn't accepted.")
    ).toBeTruthy();
    expect(templatesApi.getAllTemplates).not.toHaveBeenCalled();
  });

  it("shows Ready from the api-keys answer", async () => {
    api.listApiKeys.mockResolvedValue({
      data: {
        enabledForPlan: true,
        keys: [keyRecord],
        loginCodeTemplates: [
          {
            name: "whatching_login_code",
            language: "en",
            status: "APPROVED",
            rejectionReason: null,
            wabaId: "w1"
          }
        ]
      }
    });
    renderPage();
    expect(await screen.findByText("Ready")).toBeTruthy();
    expect(screen.queryByText("Set up login codes")).toBe(null);
  });
});
