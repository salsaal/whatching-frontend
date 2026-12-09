import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { BroadcastAudience } from "@/client-api/types/broadcasts.type";

Element.prototype.scrollIntoView ??= () => undefined;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ can: () => true })
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getAllSubscribers: () =>
    Promise.resolve({
      pagination: { page: 1, totalPages: 1 },
      data: { subscribers: [] }
    }),
  getTags: () =>
    Promise.resolve({
      data: { tags: [{ name: "VIP", contactCount: 4 }] }
    })
}));
vi.mock("@/client-api/functions/campaigns", () => ({
  listCampaigns: () => Promise.resolve({ data: { campaigns: [] } })
}));
vi.mock("@/client-api/functions/broadcasts", () => ({
  getAllBroadcasts: () => Promise.resolve({ data: { broadcasts: [] } })
}));

const { AudiencePicker, EMPTY_AUDIENCE, useAudienceSources } = await import(
  "@/components/broadcasts/AudiencePicker"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

let latest: BroadcastAudience = EMPTY_AUDIENCE;
function Harness({ start = EMPTY_AUDIENCE }: { start?: BroadcastAudience }) {
  const [audience, setAudience] = useState<BroadcastAudience>(start);
  latest = audience;
  const sources = useAudienceSources(audience, true);
  return (
    <AudiencePicker
      audience={audience}
      onChange={setAudience}
      sources={sources}
      count={12}
    />
  );
}

const renderPicker = (start?: BroadcastAudience) => {
  useOrganizationStore.setState({
    activeOrganization: { _id: "org", name: "Linen House" }
  } as never);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      <Harness start={start} />
    </QueryClientProvider>
  );
};

afterEach(() => cleanup());

describe("the audience picker", () => {
  it("offers Everyone, Filtered and Specific people", () => {
    renderPicker();
    const group = screen.getByRole("radiogroup", { name: "Who gets it" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((radio) => radio.textContent)
    ).toEqual(["Everyone", "Filtered", "Specific people"]);
  });

  it("goes straight to the filters, and saves what's picked", async () => {
    renderPicker();
    fireEvent.click(screen.getByRole("radio", { name: "Filtered" }));
    const panel = await screen.findByRole("dialog");
    fireEvent.click(within(panel).getByRole("button", { name: /Activity/ }));
    fireEvent.click(
      within(panel).getByRole("radio", { name: "Never messaged" })
    );
    expect(latest).toMatchObject({
      mode: "filter",
      filter: { activity: "never" }
    });
    expect(
      within(panel).getByRole("button", { name: "Show 12 people" })
    ).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: /^Show/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Never messaged")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit filters" })).toBeTruthy();
  });

  it("shows a saved filter as chips you can take off", () => {
    renderPicker({
      ...EMPTY_AUDIENCE,
      mode: "filter",
      filter: { tagsAll: ["VIP"], activity: "quiet_60" }
    });
    expect(screen.getByText("Has VIP")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Quiet for 60+ days" })
    );
    expect(latest.filter).toEqual({ tagsAll: ["VIP"] });
  });
});
