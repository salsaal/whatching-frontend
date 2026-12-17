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

import type {
  InstagramActivityItem,
  InstagramCommentRule,
  InstagramMedia,
  InstagramOverview
} from "@/client-api/types/instagram.type";
import type { Organization } from "@/stores/organizationStore";

// jsdom has no IntersectionObserver; the lists only use it to load more.
globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;

let routerQuery: Record<string, string> = {};
const routerReplace = vi.fn();
const routerPush = vi.fn();
vi.mock("next/router", () => ({
  useRouter: () => ({
    isReady: true,
    query: routerQuery,
    replace: routerReplace,
    push: routerPush
  })
}));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/layouts/AppMenuContext", () => ({ MobileMenuButton: () => null }));
vi.mock("@/components/common/NoAccess", () => ({
  PermissionGate: ({ children }: { children: ReactNode }) => <>{children}</>
}));
vi.mock("@/components/instagram/InstagramFlowsList", () => ({
  InstagramFlowsList: () => <p>Flows</p>
}));
vi.mock("@/components/instagram/InstagramSettingsTab", () => ({
  InstagramSettingsTab: () => <p>Settings</p>
}));
vi.mock("@/components/instagram/InstagramStartSteps", () => ({
  InstagramStartSteps: () => null
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (text: string) => toastError(text),
    success: (text: string) => toastSuccess(text),
    warning: vi.fn()
  }
}));

const disableRule = vi.fn();
const api = {
  getInstagramStatus: vi.fn(),
  getInstagramCanvases: vi.fn(),
  getInstagramOverview: vi.fn(),
  getInstagramActivity: vi.fn(),
  getInstagramCommentRules: vi.fn(),
  getInstagramMedia: vi.fn(),
  syncInstagramMedia: vi.fn(),
  syncInstagramStatus: vi.fn(),
  createInstagramCommentRule: vi.fn(),
  updateInstagramCommentRule: vi.fn()
};
vi.mock("@/client-api/functions/instagram", () => ({
  getInstagramStatus: () => api.getInstagramStatus(),
  getInstagramCanvases: () => api.getInstagramCanvases(),
  getInstagramOverview: () => api.getInstagramOverview(),
  getInstagramActivity: (params: unknown) => api.getInstagramActivity(params),
  getInstagramCommentRules: () => api.getInstagramCommentRules(),
  getInstagramMedia: (params: unknown) => api.getInstagramMedia(params),
  syncInstagramMedia: (params: unknown) => api.syncInstagramMedia(params),
  syncInstagramStatus: () => api.syncInstagramStatus(),
  createInstagramCommentRule: (payload: unknown) =>
    api.createInstagramCommentRule(payload),
  updateInstagramCommentRule: (args: unknown) =>
    api.updateInstagramCommentRule(args),
  connectInstagramLogin: vi.fn(),
  disconnectInstagram: vi.fn(),
  enableInstagramCommentRule: vi.fn(),
  disableInstagramCommentRule: (id: string) => disableRule(id),
  deleteInstagramCommentRule: vi.fn()
}));

const { default: InstagramIndexPage } = await import("@/pages/instagram");
const { InstagramPage } = await import("@/components/instagram/InstagramPage");
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { PROFILE_REFRESH_FAILED_TEXT } = await import("@/lib/instagram");

const post = (overrides: Partial<InstagramMedia> = {}): InstagramMedia => ({
  _id: "doc-m1",
  mediaId: "m1",
  caption: "New in: the Linen Shirt in sage.",
  mediaType: "IMAGE",
  thumbnailUrl: "https://cdn.example/m1.jpg",
  commentsCount: 184,
  isCommentAutomationEligible: true,
  ...overrides
});

const reel = post({
  _id: "doc-m3",
  mediaId: "m3",
  caption: "How we dye our linen.",
  mediaType: "VIDEO",
  mediaProductType: "REELS",
  mediaUrl: "https://cdn.example/m3.mp4",
  thumbnailUrl: "https://cdn.example/m3.jpg"
});

const rule = (
  overrides: Partial<InstagramCommentRule> = {}
): InstagramCommentRule => ({
  _id: "r1",
  name: "Linen Shirt price",
  status: "enabled",
  scope: "specific_media",
  mediaIds: ["m1"],
  media: [post()],
  keywordMode: "any",
  keywords: ["price"],
  publicReplyText: "Sent you a DM!",
  publicReplyAlternatives: [],
  privateReplyText: "The Linen Shirt is ₹2,499.",
  sendPublicReply: true,
  sendPrivateReply: true,
  cooldownSeconds: 86_400,
  stats: { repliesThisWeek: 124, failedThisWeek: 2, lastRepliedAt: null },
  ...overrides
});

const overview = (
  overrides: Partial<InstagramOverview> = {}
): InstagramOverview => ({
  health: "working",
  healthText: null,
  lastEventAt: null,
  comments: { rulesOn: 3, repliesThisWeek: 124, failedThisWeek: 0 },
  dms: { on: true, flowName: "Shop assistant", chatsAnsweredThisWeek: 58 },
  ai: { on: true, repliesThisWeek: 12 },
  ...overrides
});

const activity: InstagramActivityItem[] = [
  {
    id: "a1",
    kind: "comment",
    at: "2026-12-08T10:00:00.000Z",
    status: "done",
    text: "Sent @emma.brown a private message about their comment on “Linen Shirt”.",
    comment: "price?",
    person: { username: "emma.brown", subscriberId: "sub-emma" },
    post: null,
    rule: { id: "r1", name: "Linen Shirt price" },
    conversationId: "c1"
  },
  {
    id: "a2",
    kind: "comment",
    at: "2026-12-08T09:00:00.000Z",
    status: "failed",
    text: "Couldn’t reply to @arjun’s comment on “Linen Shirt”.",
    comment: "cost",
    person: { username: "arjun" },
    post: null,
    rule: null,
    conversationId: null
  }
];

const show = (tab: "home" | "comments" | "dms" | "settings") => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      {tab === "home" ? <InstagramIndexPage /> : <InstagramPage tab={tab} />}
    </QueryClientProvider>
  );
};

const status = (instagram: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    enabledForPlan: true,
    instagram: {
      status: "ready",
      health: "working",
      username: "linenandco",
      name: "Linen & Co",
      followersCount: 12480,
      mediaCount: 214,
      ...instagram
    }
  }
});

afterEach(cleanup);
beforeEach(() => {
  routerQuery = {};
  routerReplace.mockReset();
  routerPush.mockReset();
  Object.values(api).forEach((mock) => mock.mockReset());
  toastError.mockReset();
  toastSuccess.mockReset();
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1" } as Organization
  });
  api.getInstagramStatus.mockResolvedValue(status());
  api.getInstagramCanvases.mockResolvedValue({ data: { canvases: [] } });
  api.getInstagramOverview.mockResolvedValue({
    data: { overview: overview() }
  });
  api.getInstagramActivity.mockResolvedValue({
    data: { items: activity, nextBefore: null }
  });
  api.getInstagramMedia.mockResolvedValue({
    data: {
      media: [post(), reel],
      pagination: { page: 1, limit: 36, total: 2, pages: 1 }
    }
  });
  api.getInstagramCommentRules.mockResolvedValue({
    data: {
      rules: [rule()],
      pagination: { page: 1, limit: 30, total: 1, pages: 1 }
    }
  });
});

describe("Instagram Home", () => {
  it("says it's working, what's on this week, and what it did", async () => {
    show("home");
    expect(
      await screen.findByText("3 on · 124 replies this week")
    ).toBeTruthy();
    expect(
      screen.getByText("Shop assistant · answered 58 chats this week")
    ).toBeTruthy();
    expect(screen.getAllByText("Working").length).toBeGreaterThan(0);
    expect(
      screen.getByText("@linenandco · 12,480 followers · 214 posts")
    ).toBeTruthy();
    expect(
      await screen.findByText(
        "Sent @emma.brown a private message about their comment on “Linen Shirt”."
      )
    ).toBeTruthy();
    expect(screen.getByText("“price?”")).toBeTruthy();
    expect(screen.getByText("Didn't go out")).toBeTruthy();
    // Their chats when the server names the contact; else a search.
    const chats = screen.getAllByRole("link", { name: "Open chat" });
    expect(chats[0].getAttribute("href")).toBe(
      "/conversations?contact=sub-emma"
    );
    expect(chats[1].getAttribute("href")).toBe("/conversations?search=arjun");
    fireEvent.click(screen.getByRole("button", { name: "Comments" }));
    await waitFor(() =>
      expect(api.getInstagramActivity).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: "comments" })
      )
    );
  });

  it("asks to reconnect when Instagram stopped accepting replies", async () => {
    const text =
      "Instagram stopped accepting messages from Whatching for this account. Reconnect Instagram to turn replies back on.";
    api.getInstagramStatus.mockResolvedValue(
      status({ health: "needs_reconnect", healthText: text })
    );
    api.getInstagramOverview.mockResolvedValue({
      data: {
        overview: overview({ health: "needs_reconnect", healthText: text })
      }
    });
    show("home");
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getAllByText("Reconnect needed").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Reconnect Instagram" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Check again/ })).toBeTruthy();
  });

  it("says when checking the connection didn't work", async () => {
    api.syncInstagramStatus.mockResolvedValue({
      data: { instagram: {}, profileSynced: false, profileSyncError: "(#10)" }
    });
    show("home");
    fireEvent.click(
      await screen.findByRole("button", { name: "Check connection" })
    );
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(PROFILE_REFRESH_FAILED_TEXT)
    );
  });
});

describe("Instagram comment replies", () => {
  it("moves an old Comment Automation link to its own page", async () => {
    routerQuery = { tab: "rules" };
    show("home");
    await waitFor(() =>
      expect(routerReplace).toHaveBeenCalledWith("/instagram/comments")
    );
  });

  it("shows this week's numbers on each reply", async () => {
    show("comments");
    expect(
      (await screen.findAllByText("Comment replies")).length
    ).toBeGreaterThan(0);
    expect(
      await screen.findByText("124 replies this week · 2 didn't go out")
    ).toBeTruthy();
  });

  it("won't save a reply under the comment that's on but empty", async () => {
    show("comments");
    fireEvent.click(
      (await screen.findAllByRole("button", { name: /New comment reply/ }))[0]
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: "Size guide" }
    });
    fireEvent.change(within(dialog).getByLabelText("Private message"), {
      target: { value: "Here's our size guide. Reply YES for prices." }
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(toastError).toHaveBeenCalledWith(
      "Write the reply that goes under the comment, or switch it off."
    );
    expect(api.createInstagramCommentRule).not.toHaveBeenCalled();
  });

  it("saves other versions of the reply, and warns about a rule with the same word", async () => {
    api.createInstagramCommentRule.mockResolvedValue({ data: {} });
    show("comments");
    fireEvent.click(
      (await screen.findAllByRole("button", { name: /New comment reply/ }))[0]
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: "Price on all posts" }
    });
    fireEvent.click(
      within(dialog).getByRole("radio", { name: "Comments with these words" })
    );
    fireEvent.change(within(dialog).getByLabelText("Add a word"), {
      target: { value: "Price" }
    });
    fireEvent.keyDown(within(dialog).getByLabelText("Add a word"), {
      key: "Enter"
    });
    expect(
      within(dialog).getByText(
        "“Linen Shirt price” also answers comments with “price”. Only one of them replies."
      )
    ).toBeTruthy();
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Reply under the comment" }),
      { target: { value: "Sent you a DM 💚" } }
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Add another version/ })
    );
    fireEvent.change(within(dialog).getByLabelText("Other version 1"), {
      target: { value: "  Check your DMs!  " }
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Add another version/ })
    );
    // The second, left empty, isn't sent.
    expect(
      within(dialog).queryByRole("button", { name: /Add another version/ })
    ).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Private message"), {
      target: { value: "The Linen Shirt is ₹2,499. Reply YES for sizes." }
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(api.createInstagramCommentRule).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Price on all posts",
          scope: "all_media",
          mediaIds: [],
          keywords: ["Price"],
          publicReplyText: "Sent you a DM 💚",
          publicReplyAlternatives: ["Check your DMs!"],
          cooldownSeconds: 0
        })
      )
    );
  });

  it("names chosen posts by caption, and gets older posts when Instagram has more", async () => {
    api.syncInstagramMedia
      .mockResolvedValueOnce({
        data: {
          synced: 50,
          hasMore: true,
          paging: { cursors: { after: "cursor-2" } }
        }
      })
      .mockResolvedValueOnce({ data: { synced: 12, hasMore: false } });
    api.updateInstagramCommentRule.mockResolvedValue({ data: {} });
    show("comments");
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("New in: the Linen Shirt in sage.")
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Change posts/ })
    );
    await waitFor(() =>
      expect(api.getInstagramMedia).toHaveBeenCalledWith(
        expect.objectContaining({ search: "" })
      )
    );
    expect(await screen.findByText("Reel")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Get latest posts/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Get older posts" })
    );
    await waitFor(() =>
      expect(api.syncInstagramMedia).toHaveBeenLastCalledWith(
        expect.objectContaining({ after: "cursor-2" })
      )
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Get older posts" })
      ).toBeNull()
    );
    // Done works with nothing chosen, so the last post can be cleared.
    expect(
      screen.getByRole("button", { name: "Done" }).hasAttribute("disabled")
    ).toBe(false);
  });

  it("asks before switching a comment reply off", async () => {
    disableRule.mockReset();
    disableRule.mockResolvedValue({ data: {} });
    show("comments");
    fireEvent.click(
      await screen.findByRole("switch", {
        name: "Switch off Linen Shirt price"
      })
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(
        "Stop replying to comments for “Linen Shirt price”?"
      )
    ).toBeTruthy();
    expect(disableRule).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Switch off" }));
    await waitFor(() => expect(disableRule).toHaveBeenCalledWith("r1"));
  });
});
