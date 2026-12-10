import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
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
const { useReplyDraftStore } = await import("@/stores/replyDraftStore");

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

const composer = (
  client: QueryClient,
  conversationId: string,
  onSent = vi.fn()
) => (
  <QueryClientProvider client={client}>
    <ReplyComposer
      conversationId={conversationId}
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
  useReplyDraftStore.setState({ drafts: {} });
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

describe("each chat's own unsent text", () => {
  const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;

  it("stays with its chat when switching", () => {
    const client = seededClient();
    const { rerender, unmount } = render(composer(client, "c1"));
    fireEvent.change(box(), { target: { value: "About your order" } });
    rerender(composer(client, "c2"));
    expect(box().value).toBe("");
    fireEvent.change(box(), { target: { value: "Hi Ravi" } });
    rerender(composer(client, "c1"));
    expect(box().value).toBe("About your order");
    // Back to the list on a phone, then into the chat again.
    unmount();
    render(composer(client, "c2"));
    expect(box().value).toBe("Hi Ravi");
  });

  it("goes back to its own chat when sending fails after switching", async () => {
    let fail: (reason: unknown) => void = () => undefined;
    sendConversationReply.mockReturnValue(
      new Promise((_, reject) => {
        fail = reject;
      })
    );
    const client = seededClient();
    const { rerender } = render(composer(client, "c1"));
    typeAndSend("See you at 5");
    expect(box().value).toBe("");
    rerender(composer(client, "c2"));
    fail({ response: { data: { message: "Not sent." } } });
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Not sent."));
    expect(box().value).toBe("");
    rerender(composer(client, "c1"));
    expect(box().value).toBe("See you at 5");
  });
});

describe("the same message to many chats", () => {
  // A number that also runs the WhatsApp Business app (backend
  // app-number safeguards): the server asks before the 10th.
  const repeated = {
    response: {
      status: 409,
      data: {
        code: "REPEATED_MESSAGE",
        message:
          "You've sent this same message to 9 chats in the last 10 minutes. Sending the same message to many chats quickly can get the WhatsApp Business app on this number restricted. Use a broadcast instead, or send it anyway."
      }
    }
  };
  const text = "Just making sure this reached a person";

  it("asks first; Cancel keeps the text in the box", async () => {
    sendConversationReply.mockRejectedValue(repeated);
    const client = seededClient();
    renderComposer(client);

    const box = typeAndSend(text);
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(
        /You've sent this same message to 9 chats in the last 10 minutes/
      )
    ).toBeTruthy();
    expect(toastError).not.toHaveBeenCalled();
    expect(threadTexts(client)).toEqual([]);
    expect(box.value).toBe(text);

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBe(null));
    expect(box.value).toBe(text);
    expect(sendConversationReply).toHaveBeenCalledTimes(1);
  });

  it("Send anyway sends the same reply again, saying it's meant", async () => {
    sendConversationReply
      .mockRejectedValueOnce(repeated)
      .mockResolvedValueOnce({
        status: "success",
        data: {
          message: {
            _id: "m10",
            direction: "outbound",
            status: "queued",
            payload: { text },
            sentAt: "2026-12-11T10:00:00.000Z",
            createdAt: "2026-12-11T10:00:00.000Z"
          } as ChatMessage
        }
      });
    const client = seededClient();
    renderComposer(client);

    const box = typeAndSend(text);
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send anyway" })
    );

    await waitFor(() => expect(sendConversationReply).toHaveBeenCalledTimes(2));
    expect(sendConversationReply.mock.calls[0][0].payload.confirmRepeat).toBe(
      undefined
    );
    expect(sendConversationReply.mock.calls[1][0]).toMatchObject({
      conversationId: "c1",
      payload: { text, confirmRepeat: true }
    });
    expect(box.value).toBe("");
    await waitFor(() => expect(threadTexts(client)).toEqual([text]));
  });

  it("other refusals still show as before", async () => {
    sendConversationReply.mockRejectedValue({
      response: { status: 409, data: { message: "This chat is closed." } }
    });
    renderComposer(seededClient());
    typeAndSend("Hello");
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("This chat is closed.")
    );
    expect(screen.queryByRole("alertdialog")).toBe(null);
  });
});
