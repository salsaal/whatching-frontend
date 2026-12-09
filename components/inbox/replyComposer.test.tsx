import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ChatMessage,
  ConversationMessagesResponse
} from "@/client-api/types/chat.type";
import type { ThreadData } from "@/lib/pendingReplies";

const sendConversationReply = vi.fn();
vi.mock("@/client-api/functions/chat", () => ({
  sendConversationReply: (input: unknown) => sendConversationReply(input)
}));
vi.mock("@/client-api/functions/quickReplies", () => ({
  listQuickReplies: () =>
    Promise.resolve({ status: "success", data: { quickReplies: [] } })
}));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ isOwnerOrAdmin: true, can: () => true })
}));
vi.mock("@/components/media/MediaPickerDialog", () => ({
  default: () => null
}));
const toastError = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess }
}));

const { ReplyComposer } = await import("@/components/inbox/ReplyComposer");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const threadKey = ["conversation-messages", "org-1", "c1"];

const seededClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  client.setQueryData<ThreadData>(threadKey, {
    pages: [
      {
        status: "success",
        results: 0,
        pagination: { limit: 30, hasMore: false, nextCursor: null },
        data: { conversation: { id: "c1", unreadCount: 0 }, messages: [] }
      } as ConversationMessagesResponse
    ],
    pageParams: [null]
  });
  return client;
};

const threadTexts = (client: QueryClient) =>
  (
    client.getQueryData<ThreadData>(threadKey)?.pages[0].data.messages || []
  ).map(
    (message) =>
      `${message._id.startsWith("pending") ? "…" : ""}${message.payload.text}`
  );

const renderComposer = (client: QueryClient, onSent = vi.fn()) =>
  render(
    <QueryClientProvider client={client}>
      <ReplyComposer
        conversationId="c1"
        conversationName="Asha"
        replyTarget={null}
        onReplyTargetChange={vi.fn()}
        hasReplyAccess
        canReply
        isPaused={false}
        isReplyWindowClosed={false}
        isInstagramConversation={false}
        canSendTemplate={false}
        onOpenTemplate={vi.fn()}
        onSent={onSent}
      />
    </QueryClientProvider>
  );

const typeAndSend = (text: string) => {
  const box = screen.getByRole("textbox");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: "Enter" });
  return box as HTMLTextAreaElement;
};

beforeEach(() => {
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Linen House", planTier: "basic" }
  } as never);
  sendConversationReply.mockReset();
  toastError.mockReset();
  toastSuccess.mockReset();
});
afterEach(cleanup);

describe("sending a reply", () => {
  it("shows it at once, clears the box, then swaps in the sent copy", async () => {
    let answer: (value: unknown) => void = () => undefined;
    sendConversationReply.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const client = seededClient();
    const onSent = vi.fn().mockResolvedValue(undefined);
    renderComposer(client, onSent);

    const box = typeAndSend("Your order is on its way");
    expect(box.value).toBe("");
    expect(threadTexts(client)).toEqual(["…Your order is on its way"]);

    answer({
      status: "success",
      data: {
        message: {
          _id: "m9",
          direction: "outbound",
          status: "queued",
          payload: { text: "Your order is on its way" },
          sentAt: "2026-12-09T10:00:00.000Z",
          createdAt: "2026-12-09T10:00:00.000Z"
        } as ChatMessage
      }
    });
    await waitFor(() =>
      expect(threadTexts(client)).toEqual(["Your order is on its way"])
    );
    expect(onSent).toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("takes it back out and returns the text when it fails", async () => {
    sendConversationReply.mockRejectedValue({
      response: { data: { message: "The 24-hour window has closed." } }
    });
    const client = seededClient();
    renderComposer(client);

    const box = typeAndSend("Hello again");
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("The 24-hour window has closed.")
    );
    expect(threadTexts(client)).toEqual([]);
    expect(box.value).toBe("Hello again");
  });
});
