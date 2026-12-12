import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ChatMessage } from "@/client-api/types/chat.type";
import { isOldDeletionNote } from "@/lib/inbox";

const membership = vi.hoisted(() => ({ isOwnerOrAdmin: true }));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => membership
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: React.ReactNode }) => (
    <a href="https://whatching.test/plans">{children}</a>
  )
}));

const { MessageBubble } = await import("@/components/inbox/MessageBubble");

afterEach(cleanup);

const message = (overrides: Partial<ChatMessage>): ChatMessage =>
  ({
    _id: "m1",
    direction: "inbound",
    type: "text",
    displayType: "text",
    senderRole: "customer",
    status: "received",
    payload: {},
    sentAt: "2026-12-09T10:00:00.000Z",
    createdAt: "2026-12-09T10:00:00.000Z",
    ...overrides
  }) as ChatMessage;

const show = (item: ChatMessage) =>
  render(
    <MessageBubble message={item} onPreview={vi.fn()} onReplyTo={vi.fn()} />
  );

describe("deleted messages in the chat", () => {
  it("shows a message deleted since 8 Dec as one bubble", () => {
    show(
      message({
        payload: { revoked: true, revokedAt: "2026-12-09T10:05:00.000Z" }
      })
    );
    expect(screen.getByText("This message was deleted")).toBeTruthy();
  });

  it("shows an older deletion row as a small line, not a bubble", () => {
    const row = message({
      type: "unknown",
      displayType: "unknown",
      payload: {
        text: "Unsupported message",
        unsupported: {
          metaType: "revoke",
          originalType: null,
          errorCode: null,
          errorTitle: null,
          errorDetails: null
        }
      }
    });
    expect(isOldDeletionNote(row)).toBe(true);
    const { container } = show(row);
    expect(screen.getByText("The customer deleted a message.")).toBeTruthy();
    expect(container.querySelector(".rounded-2xl")).toBeNull();
    expect(container.querySelector(".rounded-full")).toBeTruthy();
  });

  it("leaves other messages it can't show as bubbles", () => {
    const row = message({
      type: "unknown",
      displayType: "unknown",
      payload: {
        unsupported: {
          metaType: "unsupported",
          originalType: "poll_creation",
          errorCode: "131051",
          errorTitle: null,
          errorDetails: null
        }
      }
    });
    expect(isOldDeletionNote(row)).toBe(false);
    expect(isOldDeletionNote({ ...row, direction: "outbound" })).toBe(false);
  });
});

describe("voice notes and audio", () => {
  it("play in the chat instead of showing as a file", () => {
    const { container } = show(
      message({
        type: "audio",
        displayType: "audio",
        payload: {
          text: "🎤 Voice message",
          mediaUrl: "https://cdn.test/v.ogg"
        },
        attachment: {
          mediaUrl: "https://cdn.test/v.ogg",
          mimeType: "audio/ogg",
          filename: null,
          publicId: null,
          storageStatus: null
        }
      })
    );
    const player = container.querySelector("audio");
    expect(player?.getAttribute("src")).toBe("https://cdn.test/v.ogg");
    expect(player?.getAttribute("aria-label")).toBe("Voice message");
    expect(
      container.querySelector("a[href='https://cdn.test/v.ogg']")
    ).toBeNull();
    expect(screen.queryByText("🎤 Voice message")).toBeNull();
  });

  it("names an audio file sent as audio", () => {
    show(
      message({
        type: "audio",
        displayType: "audio",
        attachment: {
          mediaUrl: "https://cdn.test/song.mp3",
          mimeType: "audio/mpeg",
          filename: "song.mp3",
          publicId: null,
          storageStatus: null
        }
      })
    );
    expect(screen.getByText("song.mp3")).toBeTruthy();
  });
});

describe("templates in the chat", () => {
  const sentTemplate = (template: ChatMessage["template"]) =>
    message({
      direction: "outbound",
      type: "template",
      displayType: "template",
      senderRole: "agent",
      status: "delivered",
      payload: { text: "Hi Asha, your order 1042 has shipped." },
      template
    });

  it("draws the header, filled-in body, footer and buttons", () => {
    const { container } = show(
      sentTemplate({
        name: "order_shipped",
        header: { format: "IMAGE", mediaUrl: "https://cdn.test/box.jpg" },
        body: "Hi Asha, your order *1042* has shipped.",
        footer: "Reply STOP to stop offers",
        buttons: [
          { type: "URL", text: "Track order", url: "https://shop.test/t/1" },
          { type: "COPY_CODE", text: "Copy code", code: "THANKS10" },
          { type: "QUICK_REPLY", text: "Talk to us" }
        ]
      })
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn.test/box.jpg"
    );
    expect(container.querySelector("strong")?.textContent).toBe("1042");
    expect(screen.getByText("Reply STOP to stop offers")).toBeTruthy();
    expect(
      screen.getByText("Track order").closest("a")?.getAttribute("href")
    ).toBe("https://shop.test/t/1");
    expect(screen.getByText("Copy code · THANKS10")).toBeTruthy();
    expect(screen.getByText("Talk to us")).toBeTruthy();
    // The stored words aren't shown a second time.
    expect(screen.queryByText("Hi Asha, your order 1042 has shipped.")).toBe(
      null
    );
  });

  it("shows a placeholder for media sent without a link", () => {
    show(
      sentTemplate({
        name: "offer",
        header: { format: "VIDEO" },
        body: "New arrivals"
      })
    );
    expect(screen.getByText("Video")).toBeTruthy();
    expect(screen.getByText("New arrivals")).toBeTruthy();
  });

  it("keeps today's look for older messages without the template", () => {
    show(sentTemplate(null));
    expect(
      screen.getByText("Hi Asha, your order 1042 has shipped.")
    ).toBeTruthy();
  });
});

describe("files not saved without a plan", () => {
  const notSaved = (type: string, mimeType: string, filename: string | null) =>
    message({
      type: type as ChatMessage["type"],
      displayType: type,
      payload: { text: "📷 Photo" },
      attachment: {
        mediaUrl: null,
        mimeType,
        filename,
        publicId: null,
        storageStatus: "not_saved",
        notSaved: true
      }
    });

  it("says so, with Choose a plan as a link for owners and admins", () => {
    membership.isOwnerOrAdmin = true;
    const { container } = show(notSaved("image", "image/jpeg", null));
    expect(container.textContent).toContain(
      "Photo not saved. Choose a plan to keep files."
    );
    expect(screen.getByText("Choose a plan").closest("a")).toBeTruthy();
    expect(screen.queryByText("📷 Photo")).toBeNull();
  });

  it("names the kind, and gives the rest of the team just the sentence", () => {
    membership.isOwnerOrAdmin = false;
    const { container } = show(notSaved("audio", "audio/ogg", null));
    expect(container.textContent).toContain(
      "Voice note not saved. Choose a plan to keep files."
    );
    expect(container.querySelector("a")).toBeNull();
    cleanup();
    const file = show(notSaved("document", "application/pdf", "bill.pdf"));
    expect(file.container.textContent).toContain("File not saved.");
    expect(screen.getByText("bill.pdf")).toBeTruthy();
    membership.isOwnerOrAdmin = true;
  });
});

describe("another business's automatic reply", () => {
  it("is labelled, with why on hover", () => {
    show(
      message({
        payload: {
          text: "Thank you for contacting us! We will get back to you."
        },
        autoReply: true
      })
    );
    const label = screen.getByText("Automatic reply");
    expect(label.getAttribute("title")).toBe(
      "Sent automatically by their WhatsApp. The bot didn't answer it."
    );
    expect(
      screen.getByText("Thank you for contacting us! We will get back to you.")
    ).toBeTruthy();
  });

  it("isn't labelled otherwise", () => {
    show(message({ payload: { text: "Yes please, size M" } }));
    expect(screen.queryByText("Automatic reply")).toBe(null);
  });
});

describe("messages redraw only when they change", () => {
  it("skips a redraw for the same message and an equal reply context", async () => {
    const { sameBubble } = await import("@/components/inbox/MessageBubble");
    const onPreview = vi.fn();
    const onReplyTo = vi.fn();
    const item = message({});
    const props = {
      message: item,
      onPreview,
      onReplyTo,
      replyContext: { messageId: "m0", metaMessageId: null, previewText: "Hi" }
    };
    expect(
      sameBubble(props, {
        ...props,
        replyContext: {
          messageId: "m0",
          metaMessageId: null,
          previewText: "Hi"
        }
      })
    ).toBe(true);
    expect(
      sameBubble(props, { ...props, message: { ...item, status: "read" } })
    ).toBe(false);
    expect(sameBubble(props, { ...props, reaction: "👍" })).toBe(false);
  });
});
