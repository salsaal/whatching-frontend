import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Organization } from "@/stores/organizationStore";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;

const router = { pathname: "/broadcasts", push: vi.fn(), replace: vi.fn() };
vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("next/image", () => ({
  default: (props: { alt: string }) => <span data-alt={props.alt} />
}));
vi.mock("@/hooks/useLogout", () => ({
  useLogout: () => ({ logout: vi.fn(), isLoggingOut: false })
}));

const workspaces: { list: Organization[] } = { list: [] };
vi.mock("@/client-api/functions/organizations", () => ({
  getMyOrganizations: () =>
    Promise.resolve({
      status: "success",
      data: { organizations: workspaces.list }
    })
}));

const membership = {
  isLoading: false,
  retry: vi.fn()
};
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: () => true,
    isLoading: membership.isLoading,
    permissionSchema: null,
    retry: membership.retry
  })
}));
// The gate's own shell isn't under test here.
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));

const {
  breadcrumbFor,
  FULL_WIDTH_ROUTES,
  isFullWidthPage,
  isNavItemActive,
  NAV_GROUPS,
  visibleNavGroups
} = await import("@/components/app/navigation");
const { pickAppBanner } = await import("@/lib/appBanner");
const sidebar = await import("@/lib/sidebarState");
const { WorkspaceSwitcher } = await import(
  "@/components/app/WorkspaceSwitcher"
);
const { AppSidebar } = await import("@/components/app/AppSidebar");
const { UserMenu } = await import("@/components/account/UserMenu");
const { PermissionGate } = await import("@/components/common/NoAccess");
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { useAuthStore } = await import("@/stores/authStore");

const workspace = (extra: Partial<Organization>): Organization =>
  ({
    _id: "w1",
    name: "Linen House",
    planTier: "pro",
    metaConfig: { status: "ready" },
    unreadConversationCount: 0,
    ...extra
  }) as Organization;

const withQueries = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {ui}
    </QueryClientProvider>
  );

// Radix opens a menu on Enter (the repo's other tests do the same).
const openMenu = (trigger: HTMLElement) =>
  fireEvent.keyDown(trigger, { key: "Enter" });

beforeEach(() => {
  router.pathname = "/broadcasts";
  router.push.mockReset();
  workspaces.list = [];
  membership.isLoading = false;
  membership.retry.mockReset();
  useAuthStore.setState({
    user: { _id: "u1", name: "Zaki", email: "zaki@example.com" }
  } as never);
  useOrganizationStore.setState({
    activeOrganization: workspace({}),
    organizations: [workspace({})]
  } as never);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the sidebar's groups", () => {
  it("puts Overview and Analytics first, then Inbox, Messaging, Automation, Growth", () => {
    expect(NAV_GROUPS.map((group) => group.label)).toEqual([
      null,
      "Inbox",
      "Messaging",
      "Automation",
      "Growth",
      null
    ]);
    expect(
      NAV_GROUPS.map((group) => group.items.map((item) => item.label))
    ).toEqual([
      ["Overview", "Analytics"],
      ["Conversations", "Contacts", "Bookings"],
      ["Templates", "Forms", "Broadcasts", "Drip campaigns"],
      ["WhatsApp bot", "Instagram"],
      ["Meta Ads", "Store"],
      // Help is in the account menu, not the sidebar.
      ["Media", "Settings"]
    ]);
  });

  it("shows Store only when the workspace has one", () => {
    const growth = (store: boolean) =>
      visibleNavGroups(store)
        .find((group) => group.key === "growth")
        ?.items.map((item) => item.label);
    expect(growth(false)).toEqual(["Meta Ads"]);
    expect(growth(true)).toEqual(["Meta Ads", "Store"]);
  });

  it("marks nothing on the help page, which the account menu opens", () => {
    const pathname = "/settings/help";
    const settings = NAV_GROUPS.flatMap((group) => group.items).find(
      (item) => item.label === "Settings"
    )!;
    expect(isNavItemActive(settings, "/settings/billing")).toBe(true);
    expect(
      NAV_GROUPS.flatMap((group) => group.items).some((item) =>
        isNavItemActive(item, pathname)
      )
    ).toBe(false);
  });

  it("lays the sidebar over the inbox and the flow editors", () => {
    expect(FULL_WIDTH_ROUTES).toEqual([
      "/conversations",
      "/bot/flows/[canvasId]",
      "/instagram/[canvasId]"
    ]);
    expect(isFullWidthPage("/bot/flows/[canvasId]")).toBe(true);
    expect(isFullWidthPage("/bot/flows")).toBe(false);
    expect(isFullWidthPage("/drips/new")).toBe(false);
  });

  it("says where you are in the top bar", () => {
    expect(breadcrumbFor("/broadcasts")).toEqual(["Messaging", "Broadcasts"]);
    expect(breadcrumbFor("/broadcasts/abc")).toEqual([
      "Messaging",
      "Broadcasts"
    ]);
    expect(breadcrumbFor("/overview")).toEqual(["Overview"]);
    expect(breadcrumbFor("/analytics")).toEqual(["Analytics"]);
    expect(breadcrumbFor("/settings/billing")).toEqual([
      "Settings",
      "Plan & billing"
    ]);
    expect(breadcrumbFor("/settings/help")).toEqual(["Help"]);
    expect(breadcrumbFor("/plans")).toEqual(["Plans"]);
    expect(breadcrumbFor("/somewhere-else")).toEqual([]);
  });
});

describe("one banner at a time", () => {
  const none = {
    isPaused: false,
    hideHeader: false,
    whatsappNeedsConnecting: false,
    paymentFailed: false,
    cancelled: false,
    freeEnding: false,
    noPlan: false
  };
  it("shows the most urgent", () => {
    expect(
      pickAppBanner({
        ...none,
        whatsappNeedsConnecting: true,
        paymentFailed: true,
        noPlan: true
      })
    ).toBe("whatsapp");
    expect(pickAppBanner({ ...none, paymentFailed: true, noPlan: true })).toBe(
      "paymentFailed"
    );
    expect(pickAppBanner({ ...none, cancelled: true, freeEnding: true })).toBe(
      "cancelled"
    );
    // The contact limit: stopped and over come before the plan notices,
    // "almost full" last.
    expect(
      pickAppBanner({ ...none, contactLimit: "stopped", cancelled: true })
    ).toBe("contactStopped");
    expect(pickAppBanner({ ...none, contactLimit: "over", noPlan: true })).toBe(
      "contactOver"
    );
    expect(pickAppBanner({ ...none, contactLimit: "near", noPlan: true })).toBe(
      "noPlan"
    );
    expect(pickAppBanner({ ...none, contactLimit: "near" })).toBe(
      "contactNear"
    );
    expect(
      pickAppBanner({ ...none, contactLimit: "stopped", paymentFailed: true })
    ).toBe("paymentFailed");
    expect(pickAppBanner({ ...none, freeEnding: true, noPlan: true })).toBe(
      "freeEnding"
    );
    // The trial's last days come after a cancelled plan, before the rest.
    expect(
      pickAppBanner({ ...none, trialEnding: true, freeEnding: true })
    ).toBe("trialEnding");
    expect(pickAppBanner({ ...none, cancelled: true, trialEnding: true })).toBe(
      "cancelled"
    );
    expect(pickAppBanner({ ...none, noPlan: true })).toBe("noPlan");
    expect(pickAppBanner(none)).toBe(null);
  });

  it("leaves the paused notice alone, and full-screen pages bare", () => {
    expect(pickAppBanner({ ...none, isPaused: true, noPlan: true })).toBe(null);
    expect(pickAppBanner({ ...none, hideHeader: true, noPlan: true })).toBe(
      null
    );
  });
});

describe("icons only or labels", () => {
  const setWidth = (wide: boolean) => {
    window.matchMedia = ((query: string) => ({
      matches: query === sidebar.SIDEBAR_WIDE_QUERY ? wide : false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    })) as unknown as typeof window.matchMedia;
  };
  beforeEach(() => {
    window.localStorage.clear();
    sidebar.resetSidebarState();
  });

  it("starts with labels from 1280px and remembers a collapse", () => {
    setWidth(true);
    expect(sidebar.isSidebarCollapsed()).toBe(false);
    sidebar.toggleSidebar();
    expect(sidebar.isSidebarCollapsed()).toBe(true);
    expect(window.localStorage.getItem("whatching:sidebar")).toBe("collapsed");
    sidebar.resetSidebarState();
    expect(sidebar.isSidebarCollapsed()).toBe(true);
  });

  it("starts as icons below 1280px; expanding there lasts for the visit", () => {
    setWidth(false);
    expect(sidebar.isSidebarCollapsed()).toBe(true);
    sidebar.toggleSidebar();
    expect(sidebar.isSidebarCollapsed()).toBe(false);
    expect(window.localStorage.getItem("whatching:sidebar")).toBe(null);
  });
});

describe("the workspace switcher", () => {
  it("lists each workspace with its plan, unread chats or a setup dot", async () => {
    workspaces.list = [
      workspace({}),
      workspace({
        _id: "w2",
        name: "Linen House Support — Wholesale and Bulk Orders",
        unreadConversationCount: 4
      }),
      workspace({
        _id: "w3",
        name: "Nano",
        planTier: "none",
        metaConfig: { status: "pending" } as Organization["metaConfig"]
      })
    ];
    withQueries(<WorkspaceSwitcher />);
    const trigger = await screen.findByRole("button", {
      name: "Workspace: Linen House. Switch workspace"
    });
    expect(within(trigger).getByText("Pro")).toBeTruthy();
    // Another workspace has unread chats.
    expect(
      await screen.findByLabelText("Another workspace has unread chats")
    ).toBeTruthy();

    openMenu(trigger);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByLabelText("Current workspace")).toBeTruthy();
    expect(within(menu).getByLabelText("4 unread chats")).toBeTruthy();
    expect(within(menu).getByLabelText("Needs setup")).toBeTruthy();
    expect(within(menu).getByText("No plan")).toBeTruthy();
    expect(
      within(menu).getByTitle("Linen House Support — Wholesale and Bulk Orders")
    ).toBeTruthy();
    expect(within(menu).queryByLabelText("Find a workspace")).toBe(null);

    fireEvent.click(within(menu).getByText("Nano"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/overview"));
    expect(useOrganizationStore.getState().activeOrganization?._id).toBe("w3");
  });

  it("shows a new plan at once, not the list's older answer", async () => {
    // The list was read before paying; the store has the synced workspace.
    workspaces.list = [workspace({ planTier: "none" })];
    useOrganizationStore.setState({
      activeOrganization: workspace({ planTier: "basic" })
    } as never);
    withQueries(<WorkspaceSwitcher />);
    const trigger = await screen.findByRole("button", {
      name: "Workspace: Linen House. Switch workspace"
    });
    await waitFor(() =>
      expect(within(trigger).getByText("Basic")).toBeTruthy()
    );
    openMenu(trigger);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Basic")).toBeTruthy();
    expect(within(menu).queryByText("No plan")).toBe(null);
  });

  it("offers search once there are 7 or more", async () => {
    workspaces.list = Array.from({ length: 7 }, (_, index) =>
      workspace({ _id: `w${index}`, name: `Shop ${index}` })
    );
    withQueries(<WorkspaceSwitcher />);
    const trigger = await screen.findByRole("button", {
      name: /Switch workspace/
    });
    await waitFor(() =>
      expect(
        screen.queryByLabelText("Another workspace has unread chats")
      ).toBe(null)
    );
    openMenu(trigger);
    const search = await screen.findByLabelText("Find a workspace");
    fireEvent.change(search, { target: { value: "shop 3" } });
    expect(screen.getByText("Shop 3")).toBeTruthy();
    expect(screen.queryByText("Shop 4")).toBe(null);
  });
});

describe("the sidebar", () => {
  it("groups the links, marks the page and counts unread chats", async () => {
    withQueries(<AppSidebar isStoreAvailable={false} unreadBadge="3" />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByText("Messaging")).toBeTruthy();
    expect(
      within(nav)
        .getByRole("link", { name: "Broadcasts" })
        .getAttribute("aria-current")
    ).toBe("page");
    expect(within(nav).getByLabelText("3 unread chats")).toBeTruthy();
    expect(within(nav).queryByRole("link", { name: "Help" })).toBe(null);
    expect(within(nav).queryByText("Store")).toBe(null);
    // The logo goes home.
    expect(
      screen
        .getByRole("link", { name: "Whatching: go to Overview" })
        .getAttribute("href")
    ).toBe("/overview");
  });

  it("shows icons with names for screen readers when collapsed", () => {
    const onToggle = vi.fn();
    withQueries(
      <AppSidebar collapsed onToggle={onToggle} isStoreAvailable={false} />
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).queryByText("Messaging")).toBe(null);
    expect(within(nav).getByRole("link", { name: "Contacts" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show labels" }));
    expect(onToggle).toHaveBeenCalled();
  });
});

describe("the account menu", () => {
  it("shows one Plan & billing item with the plan, and Help, inside a workspace", async () => {
    render(<UserMenu plan={{ label: "Basic (trial, 4 days left)" }} />);
    openMenu(screen.getByRole("button"));
    const menu = await screen.findByRole("menu");
    const item = within(menu).getByRole("menuitem", {
      name: /Plan & billing/
    });
    expect(item.getAttribute("href")).toBe("/settings/billing");
    expect(item.textContent).toContain("Basic (trial, 4 days left)");
    expect(within(menu).queryByText(/Plan:/)).toBe(null);
    expect(within(menu).getByRole("menuitem", { name: /Help/ })).toBeTruthy();
    expect(within(menu).queryByText(/Switch/)).toBe(null);
  });

  it("leaves the plan out outside a workspace", async () => {
    render(<UserMenu />);
    openMenu(screen.getByRole("button"));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByText(/Plan/)).toBe(null);
    expect(within(menu).getByText("Log out")).toBeTruthy();
  });
});

describe("while the page waits for the server", () => {
  it("says it can't reach Whatching after a few seconds, with Try now", () => {
    vi.useFakeTimers();
    membership.isLoading = true;
    render(
      <PermissionGate permission="contacts:view" feature="Contacts">
        <p>Contacts page</p>
      </PermissionGate>
    );
    expect(screen.queryByText(/Can't reach Whatching/)).toBe(null);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.getByText(/Can't reach Whatching/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try now" }));
    expect(membership.retry).toHaveBeenCalled();
    expect(screen.queryByText("Contacts page")).toBe(null);
  });
});
