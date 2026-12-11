import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MediaAsset, MediaFileType } from "@/client-api/types/media.type";
import { useOrganizationStore } from "@/stores/organizationStore";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const toasts = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
vi.mock("sonner", () => ({
  toast: {
    success: (text: string) => toasts.success(text),
    error: (text: string) => toasts.error(text),
    warning: (text: string) => toasts.warning(text)
  }
}));

const api = {
  getAllMedia: vi.fn(),
  uploadMedia: vi.fn(),
  bulkDeleteMedia: vi.fn()
};
vi.mock("@/client-api/functions/media", () => ({
  MEDIA_PAGE_SIZE: 100,
  MEDIA_UPLOAD_BATCH_SIZE: 10,
  getAllMedia: (params: unknown) => api.getAllMedia(params),
  uploadMedia: (files: File[]) => api.uploadMedia(files),
  bulkDeleteMedia: (ids: string[]) => api.bulkDeleteMedia(ids)
}));
vi.mock("next/router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/layouts/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>
}));

const access = { manage: true };
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({
    can: (permission: string) =>
      permission === "media:manage" ? access.manage : true,
    isLoading: false,
    permissionSchema: null
  })
}));

const { default: MediaPage } = await import("@/pages/media");
const { default: MediaPickerDialog } = await import(
  "@/components/media/MediaPickerDialog"
);

const asset = (
  index: number,
  fileType: MediaFileType = "image"
): MediaAsset => ({
  _id: `m-${index}`,
  orgId: "org-1",
  name: `file-${index}.${fileType === "image" ? "png" : fileType === "video" ? "mp4" : "pdf"}`,
  fileType,
  fileSize: 2048,
  cloudinaryUrl: `https://cdn.example.test/file-${index}.png`,
  metaHandle: "",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z"
});

const page = (
  items: MediaAsset[],
  pageNumber: number,
  total: number,
  limit = 100
) => ({
  status: "success",
  results: items.length,
  pagination: {
    page: pageNumber,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit))
  },
  data: { media: items }
});

let client: QueryClient;
const wrap = (ui: ReactNode) => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
};

const pickFiles = (files: File[]) => {
  const input = document.querySelector(
    'input[type="file"]'
  ) as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
};

const png = (name: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type: "image/png" });

afterEach(cleanup);
beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  Object.values(toasts).forEach((fn) => fn.mockReset());
  access.manage = true;
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1" }
  } as never);
});

describe("Media library page", () => {
  it("loads 100 at a time and shows Load more until everything is in", async () => {
    const first = Array.from({ length: 100 }, (_, i) => asset(i));
    const second = Array.from({ length: 40 }, (_, i) => asset(100 + i));
    api.getAllMedia.mockImplementation(({ page: p }: { page: number }) =>
      Promise.resolve(p === 1 ? page(first, 1, 140) : page(second, 2, 140))
    );
    wrap(<MediaPage />);

    expect(await screen.findByText("Showing 100 of 140 files")).toBeTruthy();
    expect(api.getAllMedia).toHaveBeenCalledWith({ page: 1, limit: 100 });
    expect(screen.getByText("100+")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() =>
      expect(api.getAllMedia).toHaveBeenCalledWith({ page: 2, limit: 100 })
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Load more" })).toBeNull()
    );
    expect(screen.getByText("140")).toBeTruthy();
    expect(screen.getByText("file-139.png")).toBeTruthy();
  });

  it("keeps the list per workspace", async () => {
    api.getAllMedia.mockResolvedValue(page([asset(1)], 1, 1));
    wrap(<MediaPage />);
    await screen.findByText("file-1.png");
    expect(
      client.getQueryCache().find({ queryKey: ["media", "library", "org-1"] })
    ).toBeTruthy();
  });

  it("shows an error with Try again, not the empty state", async () => {
    api.getAllMedia.mockRejectedValueOnce(new Error("down"));
    wrap(<MediaPage />);
    expect(
      await screen.findByText("Your media couldn't be loaded.")
    ).toBeTruthy();
    expect(screen.queryByText("No images yet")).toBeNull();

    api.getAllMedia.mockResolvedValue(page([asset(1)], 1, 1));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("file-1.png")).toBeTruthy();
  });

  it("says 'No images yet' when the tab is empty", async () => {
    api.getAllMedia.mockResolvedValue(page([asset(1, "video")], 1, 1));
    wrap(<MediaPage />);
    expect(await screen.findByText("No images yet")).toBeTruthy();
  });

  it("shows no checkboxes or Select all to people who can't manage media", async () => {
    access.manage = false;
    api.getAllMedia.mockResolvedValue(page([asset(1)], 1, 1));
    wrap(<MediaPage />);
    await screen.findByText("file-1.png");
    expect(screen.queryByText("Select all")).toBeNull();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("uploads more than 10 files in batches of 10 with one toast", async () => {
    api.getAllMedia.mockResolvedValue(page([], 1, 0));
    api.uploadMedia.mockImplementation((files: File[]) =>
      Promise.resolve({
        status: "success",
        message: `${files.length} files added.`,
        data: {
          media: files.map((_, i) => asset(i)),
          uploadedCount: files.length,
          failedCount: 0
        }
      })
    );
    wrap(<MediaPage />);
    await screen.findByText("No images yet");

    pickFiles(Array.from({ length: 23 }, (_, i) => png(`p${i}.png`)));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith("23 files added.")
    );
    expect(api.uploadMedia.mock.calls.map((call) => call[0].length)).toEqual([
      10, 10, 3
    ]);
    expect(toasts.success).toHaveBeenCalledTimes(1);
  });

  it("shows the server's message when some files couldn't be added", async () => {
    api.getAllMedia.mockResolvedValue(page([], 1, 0));
    api.uploadMedia.mockResolvedValue({
      status: "success",
      message: "1 of 2 files added. 1 couldn't be added.",
      data: { media: [asset(1)], uploadedCount: 1, failedCount: 1 }
    });
    wrap(<MediaPage />);
    await screen.findByText("No images yet");

    pickFiles([png("a.png"), png("b.png")]);
    await waitFor(() =>
      expect(toasts.warning).toHaveBeenCalledWith(
        "1 of 2 files added. 1 couldn't be added."
      )
    );
  });

  it("uses the same checks as media slots: 15 MB, MP4/3GP videos", async () => {
    api.getAllMedia.mockResolvedValue(page([], 1, 0));
    wrap(<MediaPage />);
    await screen.findByText("No images yet");

    pickFiles([new File(["x"], "clip.mov", { type: "video/quicktime" })]);
    expect(await screen.findByText("clip.mov: Use an MP4 video.")).toBeTruthy();

    pickFiles([png("big.png", 16 * 1024 * 1024)]);
    expect(
      await screen.findByText(
        "big.png: This file is over 15 MB. Use a smaller one."
      )
    ).toBeTruthy();

    // 5 MB images were refused before (1 MB limit); now fine.
    api.uploadMedia.mockResolvedValue({
      status: "success",
      message: "1 file added.",
      data: { media: [asset(1)], uploadedCount: 1, failedCount: 0 }
    });
    pickFiles([png("photo.png", 5 * 1024 * 1024)]);
    await waitFor(() => expect(api.uploadMedia).toHaveBeenCalledTimes(1));
  });

  it("keeps the delete dialog open until the delete is done", async () => {
    api.getAllMedia.mockResolvedValue(page([asset(1)], 1, 1));
    let finish: (value: unknown) => void = () => {};
    let fail: (reason: unknown) => void = () => {};
    api.bulkDeleteMedia.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          finish = resolve;
          fail = reject;
        })
    );
    wrap(<MediaPage />);
    await screen.findByText("file-1.png");

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select file-1.png" })
    );
    fireEvent.click(screen.getByRole("button", { name: /Delete selected/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(api.bulkDeleteMedia).toHaveBeenCalledWith(["m-1"])
    );
    expect(screen.getByText("Delete selected files?")).toBeTruthy();

    fail({ response: { data: { message: "Only 0 of 1 could be deleted." } } });
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith("Only 0 of 1 could be deleted.")
    );
    expect(screen.getByText("Delete selected files?")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.bulkDeleteMedia).toHaveBeenCalledTimes(2));
    finish({ status: "success", data: { deletedCount: 1 } });
    await waitFor(() =>
      expect(screen.queryByText("Delete selected files?")).toBeNull()
    );
    expect(toasts.success).toHaveBeenCalledWith("1 file deleted.");
  });
});

describe("Media picker", () => {
  it("is per workspace, searches everything loaded, and loads more", async () => {
    const first = [asset(1), asset(2)];
    const second = [{ ...asset(3), name: "menu.png" }];
    api.getAllMedia.mockImplementation(({ page: p }: { page: number }) =>
      Promise.resolve(p === 1 ? page(first, 1, 3, 2) : page(second, 2, 3, 2))
    );
    wrap(
      <MediaPickerDialog
        open
        requiredType="IMAGE"
        onOpenChange={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    expect(await screen.findByText("Showing 2 of 3 files")).toBeTruthy();
    expect(
      client.getQueryCache().find({ queryKey: ["media", "library", "org-1"] })
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search media by file name"), {
      target: { value: "menu" }
    });
    expect(
      screen.getByText("No files loaded so far match that name.")
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("menu.png")).toBeTruthy();
  });

  it("shows an error with Try again instead of 'No images yet'", async () => {
    api.getAllMedia.mockRejectedValueOnce(new Error("down"));
    wrap(
      <MediaPickerDialog
        open
        requiredType="IMAGE"
        onOpenChange={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    expect(
      await screen.findByText("Your media couldn't be loaded.")
    ).toBeTruthy();
    expect(screen.queryByText("No images yet.")).toBeNull();

    api.getAllMedia.mockResolvedValue(page([], 1, 0));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No images yet.")).toBeTruthy();
  });
});
