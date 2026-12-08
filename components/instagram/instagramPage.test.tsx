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
  InstagramCommentRule,
  InstagramMedia
} from "@/client-api/types/instagram.type";
import type { Organization } from "@/stores/organizationStore";

let startTab = "profile";
vi.mock("nuqs", async () => {
  const { useState } = await import("react");
  return {
    parseAsStringLiteral: () => ({ withDefault: () => ({}) }),
    useQueryState: () => {
      const [value, setValue] = useState(startTab);
      return [value, async (next: string) => setValue(next)];
    }
  };
});
vi.mock("next/router", () => ({
  useRouter: () => ({ isReady: true, query: {}, replace: vi.fn() })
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

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (text: string) => toastError(text),
    success: (text: string) => toastSuccess(text),
    warning: vi.fn()
  }
}));

const api = {
  getInstagramStatus: vi.fn(),
  getInstagramMedia: vi.fn(),
  getInstagramCommentRules: vi.fn(),
  getInstagramCanvases: vi.fn(),
  syncInstagramStatus: vi.fn(),
  createInstagramCommentRule: vi.fn()
};
vi.mock("@/client-api/functions/instagram", () => ({
  getInstagramStatus: () => api.getInstagramStatus(),
  getInstagramMedia: (params: unknown) => api.getInstagramMedia(params),
  getInstagramCommentRules: () => api.getInstagramCommentRules(),
  getInstagramCanvases: () => api.getInstagramCanvases(),
  syncInstagramStatus: () => api.syncInstagramStatus(),
  createInstagramCommentRule: (payload: unknown) =>
    api.createInstagramCommentRule(payload),
  connectInstagramLogin: vi.fn(),
  disconnectInstagram: vi.fn(),
  syncInstagramMedia: vi.fn(),
  updateInstagramCommentRule: vi.fn(),
  enableInstagramCommentRule: vi.fn(),
  disableInstagramCommentRule: vi.fn(),
  deleteInstagramCommentRule: vi.fn()
}));

const { default: InstagramIndexPage } = await import("@/pages/instagram");
const { useOrganizationStore } = await import("@/stores/organizationStore");
const { PROFILE_REFRESH_FAILED_TEXT } = await import("@/lib/instagram");

const page = <T,>(key: string, items: T[]) => ({
  status: "success",
  data: {
    [key]: items,
    pagination: { page: 1, limit: 30, total: items.length, pages: 1 }
  }
});

const post = (overrides: Partial<InstagramMedia> = {}): InstagramMedia => ({
  _id: "doc-m1",
  mediaId: "m1",
  caption: "New in: the Linen Shirt in sage.",
  mediaType: "IMAGE",
  thumbnailUrl: "https://cdn.example/m1.jpg",
  commentsCount: 1840,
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
  thumbnailUrl: "https://cdn.example/m3.jpg",
  commentsCount: 1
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
  privateReplyText: "The Linen Shirt is ₹2,499.",
  sendPublicReply: true,
  sendPrivateReply: true,
  cooldownSeconds: 0,
  ...overrides
});

const show = (tab: string) => {
  startTab = tab;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      <InstagramIndexPage />
    </QueryClientProvider>
  );
};

afterEach(cleanup);
beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  toastError.mockReset();
  toastSuccess.mockReset();
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1" } as Organization
  });
  api.getInstagramStatus.mockResolvedValue({
    status: "success",
    data: {
      enabledForPlan: true,
      instagram: {
        status: "ready",
        username: "linenandco",
        name: "Linen & Co",
        followersCount: 12480,
        followsCount: 312,
        mediaCount: 214
      }
    }
  });
  api.getInstagramCanvases.mockResolvedValue({ data: { canvases: [] } });
  api.getInstagramMedia.mockResolvedValue(page("media", [post(), reel]));
  api.getInstagramCommentRules.mockResolvedValue(page("rules", [rule()]));
});

describe("the Instagram page", () => {
  it("shows reels by their thumbnail picture, with plain post types", async () => {
    show("media");
    expect(await screen.findByText("Reel")).toBeTruthy();
    expect(screen.getByText("Photo")).toBeTruthy();
    expect(screen.queryByText("VIDEO")).toBeNull();
    expect(screen.queryByText("IMAGE")).toBeNull();
    expect(screen.getByText("1,840 comments")).toBeTruthy();
    expect(screen.getByText("1 comment")).toBeTruthy();
    const reelPicture = screen.getByAltText("How we dye our linen.");
    expect(reelPicture.tagName).toBe("IMG");
    expect(reelPicture.getAttribute("src")).toBe("https://cdn.example/m3.jpg");
  });

  it("formats the counts and says when a profile refresh didn't work", async () => {
    api.syncInstagramStatus.mockResolvedValue({
      data: { instagram: {}, profileSynced: false, profileSyncError: "(#10)" }
    });
    show("profile");
    expect(await screen.findByText("12,480")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Refresh profile" }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(PROFILE_REFRESH_FAILED_TEXT)
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("won't save a public reply that's switched on but empty", async () => {
    show("rules");
    fireEvent.click(
      (
        await screen.findAllByRole("button", { name: /Add comment automation/ })
      )[0]
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(
      within(dialog).getByPlaceholderText("Auto-reply to pricing comments"),
      { target: { value: "Size guide" } }
    );
    fireEvent.change(
      within(dialog).getByPlaceholderText(
        "Here are the details you asked for..."
      ),
      { target: { value: "Here's our size guide." } }
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Create automation/ })
    );
    expect(toastError).toHaveBeenCalledWith(
      "Write the reply that goes under the comment, or switch it off."
    );
    expect(api.createInstagramCommentRule).not.toHaveBeenCalled();
  });

  it("names chosen posts by caption, and the picker ignores the Posts filters", async () => {
    show("rules");
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("New in: the Linen Shirt in sage.")
    ).toBeTruthy();
    expect(within(dialog).queryByText("m1")).toBeNull();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Choose posts/ })
    );
    await waitFor(() => expect(api.getInstagramMedia).toHaveBeenCalled());
    const params = api.getInstagramMedia.mock.calls.at(-1)?.[0];
    expect(params).toEqual(expect.objectContaining({ search: "" }));
    expect(params.mediaType).toBeUndefined();
    // Done works with nothing chosen, so the last post can be cleared.
    expect(
      (await screen.findByRole("button", { name: "Done" })).hasAttribute(
        "disabled"
      )
    ).toBe(false);
  });
});
