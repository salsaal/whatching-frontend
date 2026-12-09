import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Subscriber } from "@/client-api/types/subscribers.type";

const setEligibility = vi.fn();
vi.mock("@/client-api/functions/subscribers", () => ({
  updateSubscriberBroadcastEligibility: (input: unknown) =>
    setEligibility(input),
  updateSubscriber: vi.fn(),
  getSubscriberById: vi.fn()
}));
vi.mock("@/client-api/functions/drips", () => ({
  listContactDrips: () => Promise.resolve([]),
  removeDripContact: vi.fn()
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => (
    <a href="https://whatching.test/plans">{children}</a>
  )
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { BroadcastsAndDrips } = await import(
  "@/components/contacts/ContactSummary"
);

afterEach(cleanup);

const contact = (extra: Partial<Subscriber>) =>
  ({
    _id: "s1",
    orgId: "org-1",
    phoneNumber: "919800000000",
    isOptedIn: true,
    tags: [],
    createdAt: "",
    updatedAt: "",
    ...extra
  }) as unknown as Subscriber;

const show = (item: Subscriber, canManage = true) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <BroadcastsAndDrips
        contact={item}
        canManage={canManage}
        canSeeDrips={false}
      />
    </QueryClientProvider>
  );

describe("broadcasts and drips on a contact", () => {
  it("says it in one line, with the offers switch (Set aside is in the menu)", () => {
    show(
      contact({
        broadcastStatus: {
          state: "included",
          text: "Gets broadcasts and drips."
        }
      })
    );
    expect(screen.getByText("Gets broadcasts and drips.")).toBeTruthy();
    expect(screen.getByRole("switch")).toBeTruthy();
    expect(
      screen.getByText("Marketing messages. Order updates still go.")
    ).toBeTruthy();
    expect(screen.queryByText("Set aside")).toBeNull();
  });

  it("says when a set-aside contact can come back, with Bring back", async () => {
    show(
      contact({
        broadcastEligibilityMode: "excluded",
        broadcastStatus: {
          state: "set_aside",
          text: "Set aside: doesn't get broadcasts or drips.",
          canComeBackAt: new Date(Date.now() + 5 * 86_400_000).toISOString()
        }
      })
    );
    expect(
      screen.getByText("Set aside: doesn't get broadcasts or drips.")
    ).toBeTruthy();
    expect(screen.getByText(/^Can come back from /)).toBeTruthy();
    fireEvent.click(screen.getByText("Bring back"));
    await waitFor(() =>
      expect(setEligibility).toHaveBeenCalledWith({
        subscriberId: "s1",
        mode: "auto"
      })
    );
  });

  it("links to plans when broadcasts need a paid plan", () => {
    show(
      contact({
        broadcastStatus: {
          state: "no_plan",
          text: "Broadcasts and drips need a paid plan."
        }
      })
    );
    expect(screen.getByText("See plans").getAttribute("href")).toBe(
      "https://whatching.test/plans"
    );
  });

  it("only says whether offers are on without Manage contacts", async () => {
    show(
      contact({
        offersStopped: true,
        offersStoppedReason: "stop_button",
        broadcastStatus: {
          state: "included",
          text: "Gets broadcasts and drips."
        }
      }),
      false
    );
    await waitFor(() => expect(screen.getByText("Off")).toBeTruthy());
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText("Set aside")).toBeNull();
    expect(
      screen.getByText(
        "Stopped · Tapped Stop promotions. Order updates still go."
      )
    ).toBeTruthy();
  });
});
