import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Organization } from "@/stores/organizationStore";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;

const router = {
  pathname: "/workspaces",
  query: {} as Record<string, string>,
  push: vi.fn(),
  replace: vi.fn()
};
vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("next/image", () => ({
  default: (props: { alt: string }) => <span data-alt={props.alt} />
}));
vi.mock("@/components/account/UserMenu", () => ({
  UserMenu: () => <span>Account</span>
}));

const workspaces: { list: Organization[] } = { list: [] };
const setupOrganization = vi.fn();
vi.mock("@/client-api/functions/organizations", () => ({
  getMyOrganizations: () =>
    Promise.resolve({
      status: "success",
      data: { organizations: workspaces.list }
    }),
  setupOrganization: (payload: { name: string }) => setupOrganization(payload)
}));

const { default: WorkspacesPage } = await import("@/pages/workspaces");
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { useAuthStore } = await import("@/stores/authStore");

const workspace = (extra: Partial<Organization>): Organization =>
  ({
    _id: extra.name || "w",
    name: "Shop",
    planTier: "pro",
    myRole: "owner",
    metaConfig: { status: "ready" },
    unreadConversationCount: 0,
    lastMessageAt: null,
    ...extra
  }) as Organization;

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <WorkspacesPage />
    </QueryClientProvider>
  );

beforeEach(() => {
  router.push.mockReset();
  setupOrganization.mockReset();
  window.localStorage.clear();
  useAuthStore.setState({
    user: { _id: "u1", name: "Zaki", email: "zaki@example.com" }
  } as never);
  useOrganizationStore.setState({
    activeOrganization: null,
    organizations: []
  } as never);
});
afterEach(cleanup);

describe("the Workspaces page", () => {
  it("opens the inbox from the unread count and Overview from the row", async () => {
    workspaces.list = [
      workspace({ name: "Kesar Sweets", unreadConversationCount: 3 }),
      workspace({ name: "Blue Lotus" })
    ];
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Open the inbox: 3 unread chats"
      })
    );
    expect(router.push).toHaveBeenCalledWith("/conversations");
    expect(useOrganizationStore.getState().activeOrganization?.name).toBe(
      "Kesar Sweets"
    );

    fireEvent.click(screen.getByRole("button", { name: "Blue Lotus" }));
    expect(router.push).toHaveBeenLastCalledWith("/overview");
  });

  it("opens a new workspace on its connect-a-number step", async () => {
    workspaces.list = [workspace({ name: "Kesar Sweets" })];
    setupOrganization.mockResolvedValue({
      status: "success",
      data: { organization: workspace({ _id: "new", name: "Chai Point" }) }
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: /Add workspace/ })
    );
    fireEvent.change(screen.getByLabelText("Workspace name"), {
      target: { value: "Chai Point" }
    });
    fireEvent.submit(screen.getByLabelText("Workspace name").closest("form")!);
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/overview?connectMeta=1")
    );
    expect(setupOrganization).toHaveBeenCalledWith({ name: "Chai Point" });
    expect(useOrganizationStore.getState().activeOrganization?._id).toBe("new");
  });

  it("asks a new customer for their business name, then connects a number", async () => {
    workspaces.list = [];
    setupOrganization.mockResolvedValue({
      status: "success",
      data: {
        organization: workspace({ _id: "first", name: "Emma's Linen House" })
      }
    });
    renderPage();
    const field = await screen.findByLabelText("Business name");
    expect(screen.getByText("What's your business called?")).toBeTruthy();
    expect(screen.queryByText("Workspaces")).toBeNull();
    fireEvent.change(field, { target: { value: "Emma's Linen House" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/overview?connectMeta=1")
    );
    expect(setupOrganization).toHaveBeenCalledWith({
      name: "Emma's Linen House"
    });
  });

  it("keeps the sort chosen last time in this browser", async () => {
    window.localStorage.setItem("whatching:workspaces-sort", "name");
    workspaces.list = ["Delta", "Alpha", "Charlie", "Bravo"].map((name) =>
      workspace({ name })
    );
    renderPage();
    const sort = await screen.findByRole("combobox", {
      name: "Sort workspaces"
    });
    await waitFor(() => expect(sort.textContent).toContain("Name"));
    const names = screen
      .getAllByRole("listitem")
      .map((row) => row.querySelector("button")?.textContent);
    expect(names).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });
});
