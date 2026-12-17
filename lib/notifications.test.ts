import { describe, expect, it } from "vitest";

import {
  isNotificationForMe,
  notificationHref,
  unreadBadgeText
} from "@/lib/notifications";

describe("bell links", () => {
  it("opens the chat itself", () => {
    expect(
      notificationHref({ page: "conversations", conversationId: "c1" })
    ).toBe("/conversations?conversation=c1");
    expect(
      notificationHref({ page: "conversations", conversationId: null })
    ).toBe("/conversations");
  });
  it("maps every page the server sends", () => {
    expect(notificationHref({ page: "billing", conversationId: null })).toBe(
      "/settings/billing"
    );
    expect(notificationHref({ page: "bookings", conversationId: null })).toBe(
      "/bookings"
    );
    expect(notificationHref({ page: "help", conversationId: null })).toBe(
      "/settings/help"
    );
    for (const page of [
      "plans",
      "contacts",
      "templates",
      "store",
      "overview",
      "analytics"
    ]) {
      expect(notificationHref({ page, conversationId: null })).toBe(`/${page}`);
    }
  });
  it("leads nowhere for an unknown page or none", () => {
    expect(notificationHref({ page: "moon", conversationId: null })).toBe(null);
    expect(notificationHref(null)).toBe(null);
  });
});

describe("the badge", () => {
  it("is empty at 0 and 99+ past 99", () => {
    expect(unreadBadgeText(0)).toBe("");
    expect(unreadBadgeText(7)).toBe("7");
    expect(unreadBadgeText(99)).toBe("99");
    expect(unreadBadgeText(100)).toBe("99+");
  });
});

describe("who sees a live entry", () => {
  it("keeps owner alerts to owners and admins", () => {
    const owner = { isOwnerOrAdmin: true, canViewChats: true };
    const agent = { isOwnerOrAdmin: false, canViewChats: true };
    expect(isNotificationForMe({ audience: "owner" }, owner)).toBe(true);
    expect(isNotificationForMe({ audience: "owner" }, agent)).toBe(false);
    expect(isNotificationForMe({ audience: "team" }, agent)).toBe(true);
    expect(
      isNotificationForMe(
        { audience: "team" },
        { isOwnerOrAdmin: false, canViewChats: false }
      )
    ).toBe(false);
  });
});

describe("the webhook-off entry", () => {
  it("leads to Settings → Webhooks", () => {
    expect(
      notificationHref(
        { page: "settings", conversationId: null },
        "developer_webhook_off"
      )
    ).toBe("/settings/webhooks");
    expect(notificationHref({ page: "settings", conversationId: null })).toBe(
      "/settings"
    );
  });
});
