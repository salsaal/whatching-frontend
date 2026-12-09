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

import type {
  Broadcast,
  BroadcastPartSend
} from "@/client-api/types/broadcasts.type";

vi.mock("@/components/broadcasts/BroadcastActions", () => ({
  useOrgTimezone: () => "Asia/Kolkata"
}));
vi.mock("@/lib/workspacePause", () => ({ useWorkspacePaused: () => false }));
const api = vi.hoisted(() => ({
  previewBroadcastAudienceCount: vi.fn(),
  createBroadcast: vi.fn(),
  startBroadcast: vi.fn()
}));
vi.mock("@/client-api/functions/broadcasts", () => api);

const { PartSendStrip, SendRestDialog } = await import(
  "@/components/broadcasts/PartSend"
);

const diwali = (extra: Partial<Broadcast> = {}): Broadcast =>
  ({
    _id: "b1",
    name: "Diwali sale",
    status: "completed",
    template: {
      templateId: "t1",
      name: "diwali_offer",
      language: "en",
      category: "MARKETING",
      quickReplyRoutes: [{ index: 0, label: "Shop", triggerKey: "SHOP" }]
    },
    audience: {
      mode: "filter",
      filter: { tagsAny: ["VIP"] },
      limit: 2000,
      order: "active_first"
    },
    payload: { components: [{ type: "body", parameters: [] }] },
    whatsappPhoneNumberId: "p1",
    retryOnMessagingLimit: true,
    ...extra
  }) as Broadcast;

const part = (extra: Partial<BroadcastPartSend> = {}): BroadcastPartSend => ({
  matched: 4812,
  picked: 2000,
  order: "active_first",
  remaining: 2812,
  restBroadcast: null,
  restOf: null,
  ...extra
});

const wrap = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {ui}
    </QueryClientProvider>
  );

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the part-send strip", () => {
  it("says who it went to, with Send to the rest once it's done", () => {
    const onSendRest = vi.fn();
    wrap(
      <PartSendStrip
        broadcast={diwali()}
        partSend={part()}
        canSendRest
        onSendRest={onSendRest}
      />
    );
    expect(
      screen.getByText(
        "This went to the first 2,000 of 4,812, most recently active first."
      )
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Send to the rest (2,812)" })
    );
    expect(onSendRest).toHaveBeenCalled();
  });

  it("waits for the first part to finish", () => {
    wrap(
      <PartSendStrip
        broadcast={diwali({ status: "processing" })}
        partSend={part()}
        canSendRest
        onSendRest={vi.fn()}
      />
    );
    expect(
      screen.getByText(/This is going to the first 2,000 of 4,812/)
    ).toBeTruthy();
    expect(screen.getByText(/send to the rest when it's done/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("links to the rest once it's sent, and back from the rest", () => {
    const { unmount } = wrap(
      <PartSendStrip
        broadcast={diwali()}
        partSend={part({
          remaining: null,
          restBroadcast: {
            id: "b2",
            name: "Diwali sale (rest)",
            status: "completed"
          }
        })}
        canSendRest
        onSendRest={vi.fn()}
      />
    );
    expect(
      screen
        .getByRole("link", { name: "“Diwali sale (rest)” →" })
        .getAttribute("href")
    ).toBe("/broadcasts/b2");
    expect(screen.getByText(/The rest went in/)).toBeTruthy();
    unmount();

    wrap(
      <PartSendStrip
        broadcast={diwali({ _id: "b2", name: "Diwali sale (rest)" })}
        partSend={part({
          picked: null,
          matched: null,
          remaining: null,
          restOf: { id: "b1", name: "Diwali sale" }
        })}
        canSendRest
        onSendRest={vi.fn()}
      />
    );
    expect(screen.getByText(/This is the rest of/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "“Diwali sale”" }).getAttribute("href")
    ).toBe("/broadcasts/b1");
  });

  it("shows nothing for an ordinary broadcast", () => {
    const { container } = wrap(
      <PartSendStrip
        broadcast={diwali()}
        partSend={null}
        canSendRest
        onSendRest={vi.fn()}
      />
    );
    expect(container.textContent).toBe("");
  });
});

describe("Send to the rest", () => {
  const restAudience = {
    mode: "filter",
    filter: { tagsAny: ["VIP"] },
    excludeIncludedInBroadcastId: "b1"
  };

  it("counts the rest, then makes and starts '<name> (rest)'", async () => {
    api.previewBroadcastAudienceCount.mockResolvedValue({
      data: { count: 2812 }
    });
    api.createBroadcast.mockResolvedValue({
      data: { broadcast: { _id: "b2", name: "Diwali sale (rest)" } }
    });
    api.startBroadcast.mockResolvedValue({ status: "success" });
    const onOpenChange = vi.fn();
    wrap(
      <SendRestDialog broadcast={diwali()} open onOpenChange={onOpenChange} />
    );
    expect(api.previewBroadcastAudienceCount).toHaveBeenCalledWith(
      restAudience,
      "p1",
      "t1"
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Send to 2,812" })
    );
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(api.createBroadcast).toHaveBeenCalledWith({
      name: "Diwali sale (rest)",
      templateId: "t1",
      audience: restAudience,
      components: [{ type: "body", parameters: [] }],
      phoneNumberId: "p1",
      quickReplyRoutes: [{ index: 0, label: "Shop", triggerKey: "SHOP" }],
      retryOnMessagingLimit: true
    });
    expect(api.startBroadcast).toHaveBeenCalledWith({
      broadcastId: "b2",
      payload: {}
    });
  });

  it("says the rest waits as a draft when it can't start", async () => {
    api.previewBroadcastAudienceCount.mockResolvedValue({
      data: { count: 2812 }
    });
    api.createBroadcast.mockResolvedValue({
      data: { broadcast: { _id: "b2", name: "Diwali sale (rest)" } }
    });
    api.startBroadcast.mockRejectedValue({
      response: { data: { message: "Your daily limit is used up." } }
    });
    wrap(<SendRestDialog broadcast={diwali()} open onOpenChange={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Send to 2,812" })
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      "“Diwali sale (rest)” was saved as a draft. Your daily limit is used up. You can start it from its page."
    );
  });

  it("says so when nobody else can get it", async () => {
    api.previewBroadcastAudienceCount.mockResolvedValue({ data: { count: 0 } });
    wrap(<SendRestDialog broadcast={diwali()} open onOpenChange={vi.fn()} />);
    expect(
      await screen.findByText(
        "Nobody “Diwali sale” didn't include can get it now."
      )
    ).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Close" }).length).toBe(2);
    expect(screen.queryByRole("button", { name: /^Send/ })).toBeNull();
  });
});
