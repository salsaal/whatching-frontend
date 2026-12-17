import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
  pathname: "/overview",
  query: {} as Record<string, string>,
  replace: vi.fn()
}));
vi.mock("next/router", () => ({ useRouter: () => router }));

const getMyOrganizations = vi.hoisted(() => vi.fn());
vi.mock("@/client-api/functions/organizations", () => ({
  getMyOrganizations
}));

const { useWorkspaceFromLink } = await import("@/hooks/useWorkspaceFromLink");
const { useAuthStore } = await import("@/stores/authStore");
const { useOrganizationStore } = await import("@/stores/organizationStore");

type Org = Parameters<
  ReturnType<typeof useOrganizationStore.getState>["setActiveOrganization"]
>[0];
const org = (id: string) => ({ _id: id, name: id }) as unknown as Org;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => {
  router.replace.mockReset();
  getMyOrganizations.mockReset();
  useAuthStore.setState({
    token: "t",
    user: { _id: "u1" } as never,
    isAuthenticated: true
  });
  useOrganizationStore.getState().setActiveOrganization(org("other"));
});
afterEach(cleanup);

describe("useWorkspaceFromLink", () => {
  it("does nothing without a workspace in the link", () => {
    router.query = { connectMeta: "1" };
    const { result } = renderHook(() => useWorkspaceFromLink(), { wrapper });
    expect(result.current).toEqual({ isPending: false, notMember: false });
    expect(getMyOrganizations).not.toHaveBeenCalled();
  });

  it("switches to the linked workspace, then drops it from the address", async () => {
    router.query = { connectMeta: "1", workspace: "w1", from: "shopify" };
    getMyOrganizations.mockResolvedValue({
      data: { organizations: [org("other"), org("w1")] }
    });
    const { result } = renderHook(() => useWorkspaceFromLink(), { wrapper });
    expect(result.current.isPending).toBe(true);
    await waitFor(() =>
      expect(useOrganizationStore.getState().activeOrganization?._id).toBe("w1")
    );
    expect(router.replace).toHaveBeenCalledWith(
      { pathname: "/overview", query: { connectMeta: "1" } },
      undefined,
      { shallow: true }
    );
    expect(result.current.notMember).toBe(false);
  });

  it("says so when this account isn't in the linked workspace", async () => {
    router.query = { connectMeta: "1", workspace: "w9", from: "shopify" };
    getMyOrganizations.mockResolvedValue({
      data: { organizations: [org("other")] }
    });
    const { result } = renderHook(() => useWorkspaceFromLink(), { wrapper });
    await waitFor(() => expect(result.current.notMember).toBe(true));
    expect(result.current.isPending).toBe(false);
    expect(useOrganizationStore.getState().activeOrganization?._id).toBe(
      "other"
    );
    expect(router.replace).not.toHaveBeenCalled();
  });
});
