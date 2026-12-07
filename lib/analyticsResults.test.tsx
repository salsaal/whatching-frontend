import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type {
  DashboardAnalytics,
  LatestBroadcast,
  RecentBroadcast
} from "@/client-api/types/analytics.type";
import { NeedsAttention } from "@/components/analytics/AnalyticsStatus";
import { BroadcastResultsCard } from "@/components/analytics/BroadcastResultsCard";
import { LatestBroadcastCard } from "@/components/analytics/LatestBroadcastCard";
import { LatestBroadcastsList } from "@/components/analytics/LatestBroadcastsList";
import {
  attentionItems,
  failureReasonRows,
  latestBroadcastOf,
  periodTiles,
  retryText,
  shouldAutoRefresh
} from "@/lib/analyticsResults";

afterEach(cleanup);

// Local times, so the expected wording holds in any time zone.
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const NOW = new Date(2026, 11, 7, 18, 0);

const recent = (extra: Partial<RecentBroadcast> = {}): RecentBroadcast => ({
  id: "b1",
  name: "Diwali offer",
  status: "completed",
  templateName: "diwali_offer",
  displayPhoneNumber: "+91 98310 59165",
  createdAt: at(7, 10),
  startedAt: at(7, 11),
  completedAt: at(7, 11, 40),
  messagingLimitRetry: null,
  stats: {
    totalRecipients: 3065,
    deferred: 1028,
    sent: 2000,
    delivered: 1900,
    read: 1200,
    failed: 37,
    deliveryRate: 95,
    readRate: 63.2
  },
  ...extra
});

const latest = (extra: Partial<LatestBroadcast> = {}): LatestBroadcast => ({
  ...recent(),
  replied: 124,
  repliedWithinHours: 24,
  replyRate: 6.2,
  stopped: 0,
  retry: { held: 1028, from: at(8, 11, 10), to: at(8, 11, 10) },
  failedByReason: { "131026": 30, "131049": 2, "131000": 3, unknown: 2 },
  ...extra
});

describe("failures by reason", () => {
  it("labels Meta's codes, biggest first, the rest added up last", () => {
    expect(
      failureReasonRows({
        "131026": 30,
        "131049": 2,
        "130472": 4,
        "131000": 3,
        unknown: 2,
        "131047": 0
      })
    ).toEqual([
      {
        label: "Not on WhatsApp",
        count: 30,
        href: "/contacts?tag=Not%20on%20WhatsApp"
      },
      { label: "Held back by Meta (a test group)", count: 4 },
      { label: "Meta's per-person limit", count: 2 },
      { label: "Couldn't be delivered", count: 5 }
    ]);
    expect(failureReasonRows(null)).toEqual([]);
    expect(failureReasonRows({})).toEqual([]);
  });
});

describe("the retry line", () => {
  it("gives the time once when they all retry together", () => {
    expect(retryText({ held: 1028, from: at(8, 15), to: at(8, 15) }, NOW)).toBe(
      "Waiting for a retry: 1,028 · 8 Dec, 3:00 pm"
    );
  });

  it("gives a range when the retries are spread out", () => {
    expect(
      retryText({ held: 12, from: at(8, 11, 10), to: at(8, 13, 5) }, NOW)
    ).toBe("Waiting for a retry: 12 · 8 Dec, 11:10 am – 1:05 pm");
    expect(retryText({ held: 12, from: at(8, 23), to: at(9, 1) }, NOW)).toBe(
      "Waiting for a retry: 12 · 8 Dec, 11:00 pm – 9 Dec, 1:00 am"
    );
  });

  it("says nothing when nobody is held, and leaves out a missing time", () => {
    expect(retryText({ held: 0, from: null, to: null }, NOW)).toBe(null);
    expect(retryText(null, NOW)).toBe(null);
    expect(retryText({ held: 5, from: null, to: null }, NOW)).toBe(
      "Waiting for a retry: 5"
    );
  });
});

describe("which broadcast is the latest", () => {
  const draft = recent({ id: "d1", status: "draft", startedAt: null });

  it("uses the server's latest, even when there's none", () => {
    expect(
      latestBroadcastOf({
        latestBroadcast: latest({ id: "x" }),
        recentBroadcasts: [recent()]
      })?.id
    ).toBe("x");
    expect(
      latestBroadcastOf({ latestBroadcast: null, recentBroadcasts: [recent()] })
    ).toBe(null);
  });

  it("falls back to the newest one that ran on older servers", () => {
    expect(
      latestBroadcastOf({ recentBroadcasts: [draft, recent({ id: "b2" })] })?.id
    ).toBe("b2");
    expect(latestBroadcastOf({ recentBroadcasts: [draft] })).toBe(null);
  });

  it("refreshes every minute only while one is sending or paused", () => {
    expect(
      shouldAutoRefresh({
        latestBroadcast: latest({ status: "processing" }),
        recentBroadcasts: []
      })
    ).toBe(true);
    expect(
      shouldAutoRefresh({
        recentBroadcasts: [recent({ status: "paused_limit" })]
      })
    ).toBe(true);
    expect(
      shouldAutoRefresh({
        latestBroadcast: latest(),
        recentBroadcasts: [recent()]
      })
    ).toBe(false);
    expect(shouldAutoRefresh(undefined)).toBe(false);
  });
});

describe("the period's four numbers", () => {
  const cards: DashboardAnalytics["cards"] = {
    totalContacts: 421,
    conversations: 300,
    messagesSent: 3200,
    messagesReceived: 140,
    unreadMessages: 2,
    unreadConversations: 1,
    deliveryRate: 91.4,
    activeConversations: 86,
    messagesDelivered: 2900,
    messagesRead: 1450,
    messagesFailed: 40,
    messagesHeld: 1028,
    readRate: 50,
    contactsReplied: 57
  };

  it("leads with who messaged you and the read rate", () => {
    expect(periodTiles(cards, undefined)).toEqual([
      {
        label: "Conversations",
        value: "86",
        detail: "Chats with messages in this period",
        trend: undefined
      },
      {
        label: "Messages sent",
        value: "3,200",
        detail: "2,900 delivered · 40 failed · 1,028 waiting for a retry",
        trend: undefined
      },
      {
        label: "People who messaged you",
        value: "57",
        detail: "140 messages received"
      },
      {
        label: "Read rate",
        value: "50%",
        detail: "1,450 of 2,900 delivered were read"
      }
    ]);
  });

  it("keeps the older numbers on older servers", () => {
    const older: DashboardAnalytics["cards"] = {
      totalContacts: cards.totalContacts,
      conversations: cards.conversations,
      messagesSent: cards.messagesSent,
      messagesReceived: cards.messagesReceived,
      unreadMessages: cards.unreadMessages,
      unreadConversations: cards.unreadConversations,
      deliveryRate: cards.deliveryRate,
      activeConversations: cards.activeConversations
    };
    const tiles = periodTiles(older, undefined);
    expect(tiles.map((tile) => [tile.label, tile.value])).toEqual([
      ["Conversations", "86"],
      ["Messages sent", "3,200"],
      ["Messages received", "140"],
      ["Delivery rate", "91.4%"]
    ]);
    expect(tiles[3].trendKind).toBe("rate");
  });
});

describe("needs attention", () => {
  it("lists Meta's warnings, a paused broadcast and free replies running out", () => {
    const items = attentionItems({
      alerts: [
        {
          code: "META_PAYMENT_METHOD_REQUIRED",
          message:
            "Add a payment method. Visit https://business.facebook.com/billing to resolve this issue.",
          displayPhoneNumber: "+91 98310 59165"
        },
        { code: "EMPTY" }
      ],
      broadcasts: [
        recent(),
        recent({
          id: "b2",
          name: "Weekend sale",
          status: "paused_limit",
          messagingLimitRetry: {
            status: "awaiting_consent",
            eligibleAt: null,
            scheduledAt: null,
            requiresConsent: true
          }
        })
      ],
      freeReplies: [
        {
          phoneNumberId: "p1",
          displayPhoneNumber: "+91 98310 59165",
          verifiedName: "Whatching",
          freeRepliesUsed: 812,
          freeRepliesLeft: 188,
          chargedReplies: 0,
          state: "nearly_used"
        },
        {
          phoneNumberId: "p2",
          displayPhoneNumber: "+91 90000 00000",
          verifiedName: null,
          freeRepliesUsed: 10,
          freeRepliesLeft: 990,
          chargedReplies: 0,
          state: "ok"
        }
      ]
    });
    expect(items.map((item) => [item.subject, item.text])).toEqual([
      [
        "+91 98310 59165",
        "Meta won't send messages from this number until a payment method is added to your WhatsApp Business account."
      ],
      [
        "Weekend sale",
        "Paused at Meta's daily limit. It waits for you to resume it."
      ],
      ["Whatching", "188 free customer replies left this month."]
    ]);
    expect(items[0].action).toEqual({
      href: "https://business.facebook.com/billing",
      label: "Add payment method",
      external: true
    });
    expect(items[1].action?.href).toBe("/broadcasts/b2");
  });

  it("shows nothing when all is well", () => {
    const { container } = render(<NeedsAttention items={[]} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("the latest broadcast card", () => {
  it("shows sent, delivered, read and replies, then failures and retries", () => {
    render(<LatestBroadcastCard broadcast={latest({ stopped: 3 })} />);
    expect(screen.getByText("Diwali offer")).toBeTruthy();
    expect(screen.getByText("Replied within a day")).toBeTruthy();
    expect(screen.getByText("124")).toBeTruthy();
    expect(screen.getByText("6% of sent")).toBeTruthy();
    expect(screen.getByText("of 3,065")).toBeTruthy();
    expect(screen.getByText("95% of sent")).toBeTruthy();
    expect(screen.getByText("Failed: 37")).toBeTruthy();
    const notOnWhatsApp = screen.getByRole("link", {
      name: "Not on WhatsApp: 30"
    });
    expect(notOnWhatsApp.getAttribute("href")).toBe(
      "/contacts?tag=Not%20on%20WhatsApp"
    );
    expect(screen.getByText("Couldn't be delivered: 5")).toBeTruthy();
    expect(screen.getByText(/^Waiting for a retry: 1,028 · /)).toBeTruthy();
    expect(screen.getByText("Stopped messages: 3")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /See report/ }).getAttribute("href")
    ).toBe("/broadcasts/b1");
  });

  it("hides the counted lines above 20,000 people, and stops at 0", () => {
    render(
      <LatestBroadcastCard
        broadcast={latest({
          replied: null,
          stopped: null,
          retry: null,
          failedByReason: null,
          stats: { ...recent().stats, deferred: 0, failed: 0 }
        })}
      />
    );
    expect(screen.queryByText(/Replied within/)).toBe(null);
    expect(screen.queryByText(/Stopped messages/)).toBe(null);
    expect(screen.queryByText(/Failed/)).toBe(null);
    expect(screen.queryByText(/Waiting for a retry/)).toBe(null);
  });

  it("invites a first broadcast when there's none", () => {
    render(<LatestBroadcastCard broadcast={null} />);
    expect(screen.getByText("No broadcasts yet")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Create a broadcast" })
        .getAttribute("href")
    ).toBe("/broadcasts?new=1");
  });
});

describe("broadcasts in the period", () => {
  const performance: DashboardAnalytics["broadcastPerformance"] = {
    totalRecipients: 3065,
    sent: 2000,
    held: 1028,
    delivered: 1900,
    read: 1200,
    failed: 37,
    sendRate: 65.3,
    deliveryRate: 95,
    readRate: 63.2,
    failureRate: 1.2
  };

  it("counts the held separately from the sent", () => {
    render(<BroadcastResultsCard performance={performance} />);
    expect(screen.getByText("Waiting for a retry")).toBeTruthy();
    expect(screen.getByText("1,028")).toBeTruthy();
    expect(screen.getByText("34%")).toBeTruthy();
    expect(screen.getByText("Failed")).toBeTruthy();
  });

  it("says so when there were none", () => {
    render(
      <BroadcastResultsCard
        performance={{
          ...performance,
          totalRecipients: 0,
          sent: 0,
          held: 0,
          delivered: 0,
          read: 0,
          failed: 0
        }}
      />
    );
    expect(screen.getByText("No broadcasts in this period.")).toBeTruthy();
  });

  it("links each of the latest broadcasts to its report", () => {
    render(<LatestBroadcastsList broadcasts={[recent()]} />);
    expect(
      screen
        .getAllByRole("link", { name: "Diwali offer" })
        .every((link) => link.getAttribute("href") === "/broadcasts/b1")
    ).toBe(true);
  });
});
