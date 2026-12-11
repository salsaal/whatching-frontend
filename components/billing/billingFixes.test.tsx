import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Invoice details errors, the AI top-up list, and the thank-you page.

const router = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  push: vi.fn(),
  replace: vi.fn()
}));
const api = vi.hoisted(() => ({
  getBillingProfile: vi.fn(),
  updateBillingProfile: vi.fn(),
  getAiTokenPackages: vi.fn(),
  topupAiTokens: vi.fn(),
  verifyAiTokenTopup: vi.fn(),
  syncBillingSubscription: vi.fn()
}));
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn()
}));

vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/client-api/functions/organizations", () => api);
vi.mock("@/lib/razorpayCheckout", () => ({
  loadRazorpayCheckout: async () => undefined
}));

const { default: BillingProfileForm } = await import(
  "@/components/billing/BillingProfileForm"
);
const { AiUsageTopUp } = await import("@/components/settings/AiUsageTopUp");
const { default: CongratulationsPage } = await import(
  "@/pages/congratulations"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const setOrganization = (extra: object = {}) =>
  useOrganizationStore.setState({
    activeOrganization: {
      _id: "org-1",
      name: "Linen House",
      planTier: "basic",
      subscriptionStatus: "active",
      razorpaySubscriptionId: "sub_1",
      billingPeriod: "monthly",
      billingProvider: "razorpay",
      billingProfile: { legalName: "Linen House" },
      ...extra
    }
  } as never);

const renderPage = (page: ReactNode) =>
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
      {page}
    </QueryClientProvider>
  );

const saveCheckout = (snapshot: object) =>
  window.localStorage.setItem(
    "whatching:checkout:last",
    JSON.stringify({ startedAt: new Date().toISOString(), ...snapshot })
  );

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  Object.values(toasts).forEach((fn) => fn.mockReset());
  router.query = {};
  router.replace.mockReset();
  window.localStorage.clear();
  setOrganization();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Invoice details", () => {
  beforeEach(() => {
    api.getBillingProfile.mockResolvedValue({
      data: { billingProfile: null }
    });
  });

  it("shows a field's error only after it's left, or after Save", async () => {
    renderPage(<BillingProfileForm />);
    const name = await screen.findByLabelText("Legal name *");
    expect(screen.queryByText(/Enter the legal name/)).toBe(null);
    expect(screen.queryByText(/valid billing email/)).toBe(null);

    fireEvent.blur(name);
    expect(screen.getByText(/Enter the legal name/)).toBeTruthy();
    expect(screen.queryByText(/valid billing email/)).toBe(null);

    fireEvent.click(
      screen.getByRole("button", { name: "Save invoice details" })
    );
    expect(screen.getByText(/valid billing email/)).toBeTruthy();
    expect(api.updateBillingProfile).not.toHaveBeenCalled();
  });

  it("says why a save failed, and when it saved", async () => {
    api.getBillingProfile.mockResolvedValue({
      data: {
        billingProfile: {
          legalName: "Linen House",
          billingEmail: "a@linen.test",
          address: "12 MG Road, Bengaluru",
          state: "Karnataka",
          pinCode: "560001",
          gstin: ""
        }
      }
    });
    api.updateBillingProfile.mockRejectedValueOnce({
      response: { data: { message: "That GSTIN is for another state." } }
    });
    renderPage(<BillingProfileForm />);
    await waitFor(() =>
      expect(
        (screen.getByLabelText("Legal name *") as HTMLInputElement).value
      ).toBe("Linen House")
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Save invoice details" })
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      "That GSTIN is for another state."
    );

    api.updateBillingProfile.mockResolvedValueOnce({ data: {} });
    fireEvent.click(
      screen.getByRole("button", { name: "Save invoice details" })
    );
    expect((await screen.findByRole("status")).textContent).toBe("Saved.");
    expect(screen.queryByRole("alert")).toBe(null);
  });
});

describe("AI top-ups", () => {
  it("says when there are none, with a retry", async () => {
    api.getAiTokenPackages.mockResolvedValue({ data: { packages: [] } });
    renderPage(<AiUsageTopUp />);
    expect(
      await screen.findByText(/No top-ups are available right now/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(api.getAiTokenPackages).toHaveBeenCalledTimes(2)
    );
  });

  it("says when they couldn't be loaded", async () => {
    api.getAiTokenPackages.mockRejectedValue(new Error("down"));
    renderPage(<AiUsageTopUp />);
    expect(
      await screen.findByText(/The top-ups couldn't be loaded/)
    ).toBeTruthy();
  });

  it("shows the server's reason when a top-up can't start", async () => {
    api.getAiTokenPackages.mockResolvedValue({
      data: {
        packages: [
          { packageId: "p1", label: "1M AI tokens", amountPaise: 49900 }
        ]
      }
    });
    api.topupAiTokens.mockRejectedValue({
      response: { data: { message: "Top-ups are paused for now." } }
    });
    renderPage(<AiUsageTopUp />);
    fireEvent.click(await screen.findByRole("button", { name: "Top up" }));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith("Top-ups are paused for now.")
    );
  });
});

describe("Thank-you page", () => {
  it("goes to Plan & billing without a checkout of this workspace", async () => {
    saveCheckout({ organizationId: "org-2", tier: "pro", action: "subscribe" });
    renderPage(<CongratulationsPage />);
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/settings/billing")
    );
    expect(screen.queryByText("Plan purchased")).toBe(null);
    expect(api.syncBillingSubscription).not.toHaveBeenCalled();
  });

  it("goes to Plan & billing with no checkout at all", async () => {
    renderPage(<CongratulationsPage />);
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/settings/billing")
    );
  });

  it("says purchased once the plan is on, and clears the checkout", async () => {
    api.syncBillingSubscription.mockResolvedValue({
      data: { organization: { _id: "org-1", subscriptionStatus: "active" } }
    });
    saveCheckout({
      organizationId: "org-1",
      tier: "basic",
      action: "subscribe",
      wentThroughRazorpay: true
    });
    renderPage(<CongratulationsPage />);
    expect(await screen.findByText("Plan purchased")).toBeTruthy();
    expect(window.localStorage.getItem("whatching:checkout:last")).toBe(null);
  });

  it("doesn't say purchased when nothing changed", async () => {
    saveCheckout({
      organizationId: "org-1",
      tier: "basic",
      action: "change",
      outcome: "already_on_plan",
      outcomeMessage: "You're already on Basic.",
      wentThroughRazorpay: false
    });
    renderPage(<CongratulationsPage />);
    expect(await screen.findByText("Your plan is unchanged")).toBeTruthy();
    expect(screen.getByText("You're already on Basic.")).toBeTruthy();
    expect(screen.queryByText("Plan purchased")).toBe(null);
  });

  it("says it's still confirming when the plan never turns on", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setOrganization({ planTier: "none", subscriptionStatus: "created" });
    api.syncBillingSubscription.mockResolvedValue({
      data: {
        organization: {
          _id: "org-1",
          planTier: "none",
          subscriptionStatus: "created"
        }
      }
    });
    saveCheckout({
      organizationId: "org-1",
      tier: "basic",
      action: "subscribe",
      wentThroughRazorpay: true
    });
    renderPage(<CongratulationsPage />);
    expect(await screen.findByText("Checking your payment")).toBeTruthy();
    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
    }
    expect(
      await screen.findByText("We're confirming your payment")
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "See Plan & billing" })
    ).toBeTruthy();
    expect(screen.queryByText("Plan purchased")).toBe(null);
  });
});
