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
  it("says it in one line, with Set aside and the offers switch", async () => {
    show(
      contact({
        broadcastStatus: {
          state: "included",
          text: "Gets broadcasts and drips."
        }
      })
    );
    expect(screen.getByText("Gets broadcasts and drips.")).toBeTruthy();
    expect(
      screen.getByText(
        /Keeps the chat\. Stops broadcasts and drips, and frees a place in your plan\./
      )
    ).toBeTruthy();
    expect(screen.getByRole("switch")).toBeTruthy();
    fireEvent.click(screen.getByText("Set aside"));
    await waitFor(() =>
      expect(setEligibility).toHaveBeenCalledWith({
        subscriberId: "s1",
        mode: "excluded"
      })
    );
  });

  it("says when a set-aside contact can come back, with Bring back", () => {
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
      screen.getByText(
        /^Set aside: doesn't get broadcasts or drips\. Can come back from /
      )
    ).toBeTruthy();
    expect(screen.getByText("Bring back")).toBeTruthy();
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
        "Stopped · Tapped Stop promotions. They still get order updates and replies."
      )
    ).toBeTruthy();
  });
});
