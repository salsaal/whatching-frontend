import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TemplateResult } from "@/client-api/types/analytics.type";

const insightsEnabled = { value: false };
const numbers = { coexistence: false };
vi.mock("@/client-api/functions/analytics", () => ({
  getTemplateInsightsStatus: () =>
    Promise.resolve({
      status: "success",
      data: { wabaId: "w1", templateInsightsEnabled: insightsEnabled.value }
    }),
  enableTemplateInsights: vi.fn()
}));
vi.mock("@/client-api/functions/organizations", () => ({
  getWhatsAppPhoneNumbers: () =>
    Promise.resolve({
      status: "success",
      data: {
        phoneNumbers: [{ id: "n1", coexistenceEnabled: numbers.coexistence }]
      }
    })
}));

const { TemplateResultsCard } = await import(
  "@/components/analytics/TemplateResultsCard"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const row = (extra: Partial<TemplateResult> = {}): TemplateResult => ({
  templateId: "t1",
  name: "agency_outreach",
  category: "MARKETING",
  language: "en",
  sent: 1664,
  delivered: 1601,
  read: 462,
  failed: 373,
  held: 1028,
  replied: 206,
  deliveryRate: 96.2,
  readRate: 28.9,
  replyRate: 12.4,
  clicks: null,
  ...extra
});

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

beforeEach(() => {
  insightsEnabled.value = false;
  numbers.coexistence = false;
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Acme" }
  } as never);
});
afterEach(cleanup);

describe("results per template", () => {
  it("shows shares of sent, with failed and held apart, and no clicks column without clicks", () => {
    render(
      <TemplateResultsCard
        rows={[
          row(),
          row({
            templateId: "t2",
            name: "whatching_2",
            sent: 40,
            delivered: 38,
            read: 16,
            failed: 0,
            held: 0,
            replied: 6
          })
        ]}
        canTurnOnClicks={false}
      />
    );
    const table = screen.getByRole("table");
    const headers = within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent);
    expect(headers).toEqual([
      "Template",
      "Sent",
      "Delivered",
      "Read",
      "Replied"
    ]);
    const first = within(table).getAllByRole("row")[1];
    expect(
      within(first)
        .getAllByRole("cell")
        .map((cell) => cell.textContent)
    ).toEqual([
      "agency_outreachMarketing",
      "1,664373 failed · 1,028 waiting for a retry",
      "96%",
      "28%",
      "12%"
    ]);
    expect(screen.queryByText(/click tracking/)).toBe(null);
  });

  it("adds clicks only where Meta counts them, and drops replies over the limit", () => {
    render(
      <TemplateResultsCard
        rows={[
          row({ clicks: 57, replied: null, replyRate: null }),
          row({ templateId: "t2", name: null, clicks: null, replied: null })
        ]}
        canTurnOnClicks={false}
      />
    );
    const table = screen.getByRole("table");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent)
    ).toEqual(["Template", "Sent", "Delivered", "Read", "Clicks"]);
    expect(within(table).getByText("57")).toBeTruthy();
    expect(within(table).getByText("–")).toBeTruthy();
    expect(within(table).getByText("Deleted template")).toBeTruthy();
  });

  it("shows a dash, not 0%, while nothing of a template was sent", () => {
    render(
      <TemplateResultsCard
        rows={[
          row({
            sent: 0,
            delivered: 0,
            read: 0,
            failed: 0,
            held: 2,
            replied: 0
          })
        ]}
        canTurnOnClicks={false}
      />
    );
    const cells = within(
      within(screen.getByRole("table")).getAllByRole("row")[1]
    )
      .getAllByRole("cell")
      .map((cell) => cell.textContent);
    expect(cells.slice(1)).toEqual(["02 waiting for a retry", "–", "–", "–"]);
    expect(screen.getByText("0 sent")).toBeTruthy();
  });

  it("says so when no templates went out", () => {
    render(<TemplateResultsCard rows={[]} canTurnOnClicks={false} />);
    expect(
      screen.getByText("No template messages in this period.")
    ).toBeTruthy();
  });

  it("offers click tracking to owners while it's off, never for WhatsApp Business app numbers", async () => {
    withQueries(<TemplateResultsCard rows={[row()]} canTurnOnClicks />);
    expect(await screen.findByText("Turn on click tracking")).toBeTruthy();
    cleanup();

    numbers.coexistence = true;
    withQueries(<TemplateResultsCard rows={[row()]} canTurnOnClicks />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Turn on click tracking")).toBe(null);
    cleanup();

    numbers.coexistence = false;
    insightsEnabled.value = true;
    withQueries(<TemplateResultsCard rows={[row()]} canTurnOnClicks />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Turn on click tracking")).toBe(null);
  });
});
