import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BotCanvasTrigger } from "@/client-api/types/bot.type";
import type { CampaignSource } from "@/client-api/types/campaigns.type";
import type { AdReplyDraft } from "@/lib/adReplies";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;

const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: (text: string) => toastError(text) }
}));

const botSettings: { value: Record<string, unknown> } = { value: {} };
const updateBotSettings = vi.fn();
vi.mock("@/client-api/functions/bot", () => ({
  getBotSettings: () =>
    Promise.resolve({
      status: "success",
      data: { settings: botSettings.value }
    }),
  updateBotSettings: (payload: unknown) => updateBotSettings(payload),
  getBotFlowTriggers: () =>
    Promise.resolve({
      status: "success",
      data: {
        triggers: [
          { triggerKey: "PRICE_LIST", name: "Price list", nodeId: "n1" },
          { triggerKey: "OPT_IN", name: "Subscribe", nodeId: "n2" }
        ]
      }
    }),
  isNoPublishedFlowError: () => false
}));

const campaigns: { list: CampaignSource[] } = { list: [] };
const performance: { value: Record<string, unknown> } = { value: {} };
const updateCampaignSource = vi.fn();
vi.mock("@/client-api/functions/campaigns", () => ({
  listCampaigns: () =>
    Promise.resolve({
      status: "success",
      data: {
        campaigns: campaigns.list,
        pagination: { page: 1, limit: 50, total: 1, pages: 1 }
      }
    }),
  updateCampaignSource: (args: unknown) => updateCampaignSource(args),
  getCampaignPerformance: () =>
    Promise.resolve({ status: "success", data: performance.value })
}));

const access = { flows: true };
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: (permission: string) =>
      permission === "flows:manage" ? access.flows : true,
    isLoading: false
  })
}));
vi.mock("@/stores/organizationStore", () => ({
  useOrganizationStore: (
    selector: (state: { activeOrganization: { _id: string } }) => unknown
  ) => selector({ activeOrganization: { _id: "org-1" } })
}));

const { AdReplyCard } = await import("@/components/campaigns/AdReplyCard");
const { AdReplyDialog } = await import("@/components/campaigns/AdReplyDialog");
const { AdsList } = await import("@/components/campaigns/AdsList");
const { AdResultsDialog } = await import(
  "@/components/campaigns/AdResultsDialog"
);
const { RenameAdDialog } = await import(
  "@/components/campaigns/RenameAdDialog"
);
const { AdsChecklist } = await import("@/components/campaigns/AdsChecklist");
const { AdReplyPreview, formatWhatsAppText } = await import(
  "@/components/campaigns/AdReplyPreview"
);

const wrap = (ui: ReactNode) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
};

const ad = (overrides: Partial<CampaignSource> = {}): CampaignSource => ({
  _id: "cs-1",
  orgId: "org-1",
  sourceId: "ad-1",
  label: "Summer Sale · Video 1",
  labelSource: "meta_api",
  campaignId: "c-1",
  campaignName: "Summer Sale",
  sourceType: "ad",
  firstSeenAt: "2026-11-01T00:00:00.000Z",
  lastTouchAt: "2026-11-20T00:00:00.000Z",
  touchCount: 9,
  subscriberCount: 7,
  ...overrides
});

// An ad listed from the ad account that nobody has messaged from yet.
const waitingAd = (overrides: Partial<CampaignSource> = {}) =>
  ad({
    _id: "cs-9",
    sourceId: "ad-9",
    label: "Winter Sale · Reel",
    campaignName: "Winter Sale",
    firstSeenAt: null,
    lastTouchAt: null,
    touchCount: 0,
    subscriberCount: 0,
    addedFromMeta: true,
    metaStatus: "ACTIVE",
    ...overrides
  });

const listProps = (
  extra: Partial<Parameters<typeof AdsList>[0]> = {}
): Parameters<typeof AdsList>[0] => ({
  data: {
    campaigns: [],
    pagination: { page: 1, limit: 50, total: 0, pages: 0 },
    waitingCount: 0,
    adAccount: { connected: false, lastCheckedAt: null }
  },
  isLoading: false,
  isError: false,
  range: "30d",
  onRangeChange: vi.fn(),
  sort: "recent",
  onSortChange: vi.fn(),
  filter: "all",
  onFilterChange: vi.fn(),
  page: 1,
  onPageChange: vi.fn(),
  guessedCount: 0,
  adAccountConnected: false,
  canManageReplies: true,
  flows: [
    { triggerKey: "PRICE_LIST", name: "Price list", nodeId: "n1" }
  ] as BotCanvasTrigger[],
  allAds: { mode: "message", text: "Thanks for asking!" },
  onReply: vi.fn(),
  onRename: vi.fn(),
  onResults: vi.fn(),
  onUseMetaName: vi.fn(),
  ...extra
});

const withAds = (
  list: CampaignSource[],
  extra: Partial<NonNullable<Parameters<typeof AdsList>[0]["data"]>> = {}
) => ({
  campaigns: list,
  pagination: { page: 1, limit: 50, total: list.length, pages: 1 },
  waitingCount: list.filter((item) => item.touchCount === 0).length,
  adAccount: { connected: true, lastCheckedAt: null },
  ...extra
});

afterEach(cleanup);
beforeEach(() => {
  toastError.mockReset();
  updateBotSettings.mockReset();
  updateCampaignSource.mockReset();
  botSettings.value = { isBotEnabled: true };
  campaigns.list = [];
  access.flows = true;
});

describe("the reply for all ads", () => {
  it("starts on 'Let the bot answer', previews and saves a typed message", async () => {
    updateBotSettings.mockResolvedValue({
      status: "success",
      data: {
        settings: {
          isBotEnabled: true,
          adReply: { mode: "message", text: "Thanks!" }
        }
      }
    });
    wrap(<AdReplyCard adAccountConnected={false} />);

    const bot = await screen.findByRole("radio", {
      name: "Let the bot answer"
    });
    expect(bot.getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("radio", { name: /Same as all ads/ })).toBeNull();
    expect(
      screen.getByText(/Each ad shows up below after the first person/)
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: "Send a message" }));
    expect(screen.getByText("Not saved yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Type the message to send.")).toBeTruthy();
    expect(updateBotSettings).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Message to send"), {
      target: { value: "Thanks!" }
    });
    expect(screen.getByText("7/1024")).toBeTruthy();
    // The preview shows what they get back.
    expect(screen.getByText("From your ad · sample")).toBeTruthy();
    expect(screen.getByText("Hi! Can I get more info on this?")).toBeTruthy();
    expect(screen.getAllByText("Thanks!").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(updateBotSettings).toHaveBeenCalledWith({
        adReply: { mode: "message", text: "Thanks!" }
      })
    );
  });

  it("warns only when the bot is off and the reply needs it", async () => {
    botSettings.value = { isBotEnabled: false };
    wrap(<AdReplyCard adAccountConnected />);
    expect(
      await screen.findByText(/Your bot is off, so this reply won't be sent/)
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Bot settings" }).getAttribute("href")
    ).toBe("/bot/settings");
    expect(screen.getByText(/including new ads/)).toBeTruthy();

    // A typed message goes out with the bot off: no warning.
    fireEvent.click(screen.getByRole("radio", { name: "Send a message" }));
    expect(
      screen.queryByText(/Your bot is off, so this reply won't be sent/)
    ).toBeNull();
  });

  it("shows the backend's message when saving fails", async () => {
    updateBotSettings.mockRejectedValue({
      response: {
        data: {
          message:
            "That flow isn’t live in your bot. Publish it first, then choose it again."
        }
      }
    });
    botSettings.value = {
      isBotEnabled: true,
      adReply: { mode: "message", text: "Old" }
    };
    wrap(<AdReplyCard adAccountConnected={false} />);
    fireEvent.change(await screen.findByLabelText("Message to send"), {
      target: { value: "New" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "That flow isn’t live in your bot. Publish it first, then choose it again."
      )
    );
  });
});

describe("one ad's reply", () => {
  it("goes back to the all-ads reply, saying what that is now", async () => {
    botSettings.value = {
      isBotEnabled: true,
      adReply: { mode: "flow", triggerKey: "PRICE_LIST" }
    };
    updateCampaignSource.mockResolvedValue({
      status: "success",
      data: { campaign: ad() }
    });
    wrap(
      <AdReplyDialog
        campaign={ad({ reply: { mode: "message", text: "Hi" } })}
        onOpenChange={() => undefined}
      />
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Summer Sale · Video 1")).toBeTruthy();
    expect(
      within(dialog).getByText(/This replaces the reply for all ads/)
    ).toBeTruthy();
    expect(
      (within(dialog).getByLabelText("Message to send") as HTMLTextAreaElement)
        .value
    ).toBe("Hi");

    fireEvent.click(
      await within(dialog).findByRole("radio", {
        name: "Same as all ads (now: Flow: Price list)"
      })
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(updateCampaignSource).toHaveBeenCalledWith({
        campaignSourceId: "cs-1",
        reply: { mode: "default" }
      })
    );
  });

  it("asks for a flow before saving 'Start a flow'", async () => {
    wrap(<AdReplyDialog campaign={ad()} onOpenChange={() => undefined} />);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("radio", { name: "Start a flow" })
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByText("Choose the flow to start.")).toBeTruthy();
    expect(updateCampaignSource).not.toHaveBeenCalled();
  });

  it("speaks to the first person for an ad nobody has messaged from", async () => {
    wrap(
      <AdReplyDialog campaign={waitingAd()} onOpenChange={() => undefined} />
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/Nobody has messaged from this ad yet/)
    ).toBeTruthy();
  });
});

describe("the list of ads", () => {
  it("shows people in the period, Meta's status and each ad's reply", () => {
    wrap(
      <AdsList
        {...listProps({
          adAccountConnected: true,
          data: withAds([
            ad({
              reply: { mode: "flow", triggerKey: "PRICE_LIST" },
              inRange: { people: 3, chats: 4 },
              replySentCount: 12,
              metaStatus: "PAUSED"
            }),
            ad({
              _id: "cs-2",
              sourceId: "ad-2",
              label: "Summer Sale · Photo",
              inRange: { people: 0, chats: 0 }
            }),
            waitingAd()
          ])
        })}
      />
    );
    const table = screen.getByRole("table");
    expect(within(table).getByText("People (30 days)")).toBeTruthy();
    expect(within(table).getByText("Summer Sale · Video 1")).toBeTruthy();
    expect(within(table).getAllByText("7 all time")).toHaveLength(2);
    expect(within(table).getByText("Paused")).toBeTruthy();
    expect(within(table).getByText("Flow: Price list")).toBeTruthy();
    expect(within(table).getByText("Sent to 12")).toBeTruthy();
    expect(
      within(table).getByText("Same as all ads (now: Send a message)")
    ).toBeTruthy();
    // The ad nobody has messaged from yet.
    expect(within(table).getByText("Running")).toBeTruthy();
    expect(within(table).getByText("No messages yet")).toBeTruthy();
    expect(
      within(table).getByRole("button", { name: "Set a reply for this ad" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "No messages yet (1)" })
    ).toBeTruthy();
  });

  it("opens the reply box from a row", () => {
    const onReply = vi.fn();
    wrap(<AdsList {...listProps({ onReply, data: withAds([waitingAd()]) })} />);
    fireEvent.click(
      within(screen.getByRole("table")).getByRole("button", {
        name: "Set a reply for this ad"
      })
    );
    expect(onReply).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "cs-9" })
    );
  });

  it("shows the reply read-only without bot access", () => {
    wrap(
      <AdsList
        {...listProps({
          canManageReplies: false,
          data: withAds([ad(), waitingAd()])
        })}
      />
    );
    const table = screen.getByRole("table");
    expect(within(table).getByText("Reply sent")).toBeTruthy();
    expect(
      within(table).queryByRole("button", { name: /Set a reply/ })
    ).toBeNull();
    expect(within(table).getAllByText("Same as all ads").length).toBe(2);
  });

  it("offers to fix guessed names in one line", () => {
    const onFilterChange = vi.fn();
    wrap(
      <AdsList
        {...listProps({
          guessedCount: 2,
          onFilterChange,
          data: withAds([ad({ labelSource: "headline" })], {
            adAccount: { connected: false, lastCheckedAt: null }
          })
        })}
      />
    );
    expect(
      screen.getByText(/2 ads show a name we guessed from the ad's text/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show them" }));
    expect(onFilterChange).toHaveBeenCalledWith("guessed");
  });

  it("explains how ads arrive when there are none", () => {
    wrap(<AdsList {...listProps()} />);
    expect(screen.getByText("No ads yet")).toBeTruthy();
    expect(
      screen.getByText(
        /Connect your ad account to see your ads before anyone messages/
      )
    ).toBeTruthy();
    // No sort or period controls over an empty list.
    expect(screen.queryByRole("group", { name: "Sort" })).toBeNull();
  });

  it("pages through more than 50 ads", () => {
    const onPageChange = vi.fn();
    wrap(
      <AdsList
        {...listProps({
          onPageChange,
          data: withAds([ad()], {
            pagination: { page: 1, limit: 50, total: 120, pages: 3 }
          })
        })}
      />
    );
    expect(screen.getByText("1–50 of 120")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe("an ad's results", () => {
  it("shows the whole campaign's spend, labelled as such", async () => {
    performance.value = {
      campaign: ad(),
      scope: "campaign",
      campaignName: "Summer Sale",
      adsInCampaign: 3,
      spendAvailable: true,
      range: { start: "2026-10-27", end: "2026-11-26" },
      spend: {
        amount: 1200,
        currency: "INR",
        impressions: 5000,
        clicks: 120,
        reach: 4000,
        reachAtLeast: true
      },
      leadsInRange: 0,
      touches: { subscriberCount: 40, touchCount: 55 },
      costPerConversation: null
    };
    wrap(
      <AdResultsDialog
        campaign={ad()}
        initialRange="30d"
        onOpenChange={() => undefined}
      />
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("Whole campaign: Summer Sale (3 ads)")
    ).toBeTruthy();
    expect(within(dialog).getByText("₹1,200.00")).toBeTruthy();
    expect(within(dialog).getByText("Cost per person")).toBeTruthy();
    // Reach over several days is the biggest day, so "at least".
    expect(within(dialog).getByText("At least 4,000")).toBeTruthy();
    expect(within(dialog).getByText("–")).toBeTruthy();
    expect(
      within(dialog).getByText(/People from this ad, all time:/).textContent
    ).toContain("40");
    expect(within(dialog).getByRole("group", { name: "Period" })).toBeTruthy();
  });

  it("says 'This ad' for the ad's own numbers, and what to do without spend", async () => {
    performance.value = {
      campaign: ad(),
      scope: "ad",
      spendAvailable: true,
      range: { start: "2026-10-27", end: "2026-11-26" },
      spend: {
        amount: 300,
        currency: "INR",
        impressions: 900,
        clicks: 30,
        reach: 800
      },
      leadsInRange: 6,
      touches: { subscriberCount: 7, touchCount: 9 },
      costPerConversation: 50
    };
    const view = wrap(
      <AdResultsDialog
        campaign={ad()}
        initialRange="7d"
        onOpenChange={() => undefined}
      />
    );
    expect(await screen.findByText("This ad")).toBeTruthy();
    expect(screen.getByText("₹50.00")).toBeTruthy();
    expect(screen.getByText("800")).toBeTruthy();
    view.unmount();

    performance.value = {
      campaign: ad(),
      spendAvailable: false,
      message: "Connect your Meta ad account to see what you spent on this ad.",
      range: { start: "2026-10-27", end: "2026-11-26" },
      spend: null,
      touches: { subscriberCount: 7, touchCount: 9 }
    };
    wrap(
      <AdResultsDialog
        campaign={ad({ _id: "cs-3" })}
        initialRange="30d"
        onOpenChange={() => undefined}
      />
    );
    expect(
      await screen.findByText(
        "Connect your Meta ad account to see what you spent on this ad."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/₹0/)).toBeNull();
  });
});

describe("renaming an ad", () => {
  it("starts from the current name and can go back to Meta's", async () => {
    updateCampaignSource.mockResolvedValue({
      status: "success",
      data: { campaign: ad() }
    });
    wrap(
      <RenameAdDialog
        campaign={ad({
          label: "My summer ad",
          labelSource: "manual",
          adName: "Video 1"
        })}
        onOpenChange={() => undefined}
      />
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      (within(dialog).getByLabelText("Ad name") as HTMLInputElement).value
    ).toBe("My summer ad");
    expect(
      within(dialog).getByText(/Meta calls it "Summer Sale · Video 1"/)
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Use Meta's name" })
    );
    await waitFor(() =>
      expect(updateCampaignSource).toHaveBeenCalledWith({
        campaignSourceId: "cs-1",
        resetName: true
      })
    );
  });

  it("offers Meta's name only after a rename", async () => {
    wrap(<RenameAdDialog campaign={ad()} onOpenChange={() => undefined} />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/Use Meta's name/)).toBeNull();
  });
});

describe("getting started", () => {
  beforeEach(() => window.localStorage.clear());

  it("lists the steps, the ad account only while it's not connected", async () => {
    const { rerender } = render(
      <AdsChecklist
        orgId="org-1"
        replyChosen={false}
        adAccountConnected={false}
        hasAds={false}
      />
    );
    expect(
      await screen.findByText("Connect your Meta ad account")
    ).toBeTruthy();
    expect(screen.getByText("Run an ad that opens WhatsApp")).toBeTruthy();
    rerender(
      <AdsChecklist
        orgId="org-1"
        replyChosen
        adAccountConnected
        hasAds={false}
      />
    );
    expect(screen.queryByText("Connect your Meta ad account")).toBeNull();
    // Done once the reply is saved and an ad is here, account or not.
    rerender(
      <AdsChecklist
        orgId="org-1"
        replyChosen
        adAccountConnected={false}
        hasAds
      />
    );
    expect(screen.queryByText("Getting started with ads")).toBeNull();
  });

  it("can be hidden early, remembered per workspace", async () => {
    const first = render(
      <AdsChecklist
        orgId="org-1"
        replyChosen={false}
        adAccountConnected={false}
        hasAds={false}
      />
    );
    fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
    expect(screen.queryByText("Getting started with ads")).toBeNull();
    first.unmount();

    render(
      <AdsChecklist
        orgId="org-1"
        replyChosen={false}
        adAccountConnected={false}
        hasAds={false}
      />
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText("Getting started with ads")).toBeNull();
    cleanup();

    render(
      <AdsChecklist
        orgId="org-2"
        replyChosen={false}
        adAccountConnected={false}
        hasAds={false}
      />
    );
    expect(await screen.findByText("Getting started with ads")).toBeTruthy();
  });
});

describe("the chat preview", () => {
  const draft = (extra: Partial<AdReplyDraft>): AdReplyDraft => ({
    mode: "message",
    text: "",
    triggerKey: "",
    ...extra
  });
  const flows = [
    { triggerKey: "AGENT", name: "Agent Trigger", nodeId: "n1" }
  ] as BotCanvasTrigger[];

  it("shows a typed reply as WhatsApp would, keeping line breaks and *bold*", () => {
    const { container } = render(
      <AdReplyPreview
        draft={draft({ text: "Hi *there*!\nReply _1_ for prices." })}
        flows={flows}
      />
    );
    expect(container.querySelector("strong")?.textContent).toBe("there");
    expect(container.querySelector("em")?.textContent).toBe("1");
    expect(container.textContent).toContain("Hi there!\nReply 1 for prices.");
    expect(screen.getByLabelText("Read")).toBeTruthy();
  });

  it("says what happens for the bot, a flow, or an empty message", () => {
    const view = render(
      <AdReplyPreview draft={draft({ mode: "off" })} flows={flows} />
    );
    expect(screen.getByText("Your bot's usual reply")).toBeTruthy();
    view.rerender(
      <AdReplyPreview
        draft={draft({ mode: "flow", triggerKey: "AGENT" })}
        flows={flows}
      />
    );
    expect(
      screen.getByText('Your bot starts the flow "Agent Trigger".')
    ).toBeTruthy();
    view.rerender(<AdReplyPreview draft={draft({})} flows={flows} />);
    expect(screen.getByText("Your message shows here")).toBeTruthy();
  });

  it("formats only marks that hug the words", () => {
    expect(formatWhatsAppText("2 * 3 * 4")).toEqual(["2 * 3 * 4"]);
    expect(formatWhatsAppText("order_status_update")).toEqual([
      "order_status_update"
    ]);
    expect(formatWhatsAppText("_Thanks_")).toHaveLength(1);
  });
});
