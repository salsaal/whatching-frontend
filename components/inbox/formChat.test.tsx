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

import type { ChatMessage } from "@/client-api/types/chat.type";
import type { WhatsAppForm } from "@/client-api/types/forms.type";

// WhatsApp Forms in a chat: "Form" in the composer, and the two bubbles.

const api = vi.hoisted(() => ({ listForms: vi.fn(), sendForm: vi.fn() }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("@/client-api/functions/forms", () => api);
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ can: () => true, isOwnerOrAdmin: true })
}));
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => <a>{children}</a>
}));

const { SendFormButton, FORM_WINDOW_CLOSED_TEXT } = await import(
  "@/components/inbox/SendFormButton"
);
const { MessageBubble } = await import("@/components/inbox/MessageBubble");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const form = (extra: Partial<WhatsAppForm>) =>
  ({
    id: "f1",
    name: "Get a callback",
    status: "published",
    readyEverywhere: true,
    notReadyOn: [],
    buttonText: "Fill in",
    messageText: "Want us to call you? Fill in this short form.",
    ...extra
  }) as WhatsAppForm;

const withQueries = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false }
          }
        })
      }
    >
      {ui}
    </QueryClientProvider>
  );

beforeEach(() => {
  api.listForms.mockReset();
  api.sendForm.mockReset();
  toasts.success.mockReset();
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Linen House" }
  } as never);
});
afterEach(() => cleanup());

describe("Form in the composer", () => {
  const listing = (forms: WhatsAppForm[], enabledForPlan = true) =>
    api.listForms.mockResolvedValue({ data: { forms, enabledForPlan } });

  it("is locked while the 24-hour window is closed", async () => {
    listing([form({})]);
    withQueries(
      <SendFormButton
        conversationId="c1"
        whatsappAccountId="waba_1"
        isReplyWindowClosed
        isPaused={false}
        onSent={vi.fn()}
      />
    );
    const button = await screen.findByRole("button", {
      name: `Send a form. ${FORM_WINDOW_CLOSED_TEXT}`
    });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBe(null);
  });

  it("isn't there without a published form, or on Basic", async () => {
    listing([form({ status: "draft" })]);
    const { unmount } = withQueries(
      <SendFormButton
        conversationId="c1"
        isReplyWindowClosed={false}
        isPaused={false}
        onSent={vi.fn()}
      />
    );
    await waitFor(() => expect(api.listForms).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /Send a form/ })).toBe(null);
    unmount();

    listing([form({})], false);
    withQueries(
      <SendFormButton
        conversationId="c1"
        isReplyWindowClosed={false}
        isPaused={false}
        onSent={vi.fn()}
      />
    );
    await waitFor(() => expect(api.listForms).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("button", { name: /Send a form/ })).toBe(null);
  });

  it("sends a form ready on this chat's number", async () => {
    listing([
      form({}),
      form({ id: "f2", name: "Feedback", notReadyOn: ["waba_1"] })
    ]);
    api.sendForm.mockResolvedValue({ status: "success" });
    const onSent = vi.fn();
    withQueries(
      <SendFormButton
        conversationId="c1"
        whatsappAccountId="waba_1"
        isReplyWindowClosed={false}
        isPaused={false}
        onSent={onSent}
      />
    );
    fireEvent.click(await screen.findByRole("button", { name: "Send a form" }));
    const feedback = await screen.findByRole("radio", { name: /Feedback/ });
    expect(feedback.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByText("Not ready on this chat's number yet. Publish it again.")
    ).toBeTruthy();
    expect(
      screen
        .getByRole("radio", { name: /Get a callback/ })
        .getAttribute("aria-checked")
    ).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Send form" }));
    await waitFor(() => expect(api.sendForm).toHaveBeenCalledWith("f1", "c1"));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(toasts.success).toHaveBeenCalledWith("Form sent.");
  });
});

describe("forms in the chat", () => {
  const message = (overrides: Partial<ChatMessage>): ChatMessage =>
    ({
      _id: "m1",
      direction: "inbound",
      type: "interactive",
      displayType: "interactive",
      senderRole: "customer",
      status: "received",
      payload: {},
      sentAt: "2026-12-11T10:00:00.000Z",
      createdAt: "2026-12-11T10:00:00.000Z",
      ...overrides
    }) as ChatMessage;
  const show = (item: ChatMessage) =>
    render(
      <MessageBubble message={item} onPreview={vi.fn()} onReplyTo={vi.fn()} />
    );

  it("shows a sent form with its button and which form it was", () => {
    show(
      message({
        direction: "outbound",
        senderRole: "agent",
        status: "sent",
        payload: {
          interactive: {
            type: "flow",
            body: { text: "Book your appointment here." },
            action: { name: "flow", parameters: { flow_cta: "Book now" } }
          },
          interactiveType: "flow"
        },
        interactive: {
          interactiveType: "flow",
          replyId: null,
          replyTitle: null
        },
        form: { formId: "f2", name: "Book an appointment" }
      })
    );
    expect(screen.getByText("Book your appointment here.")).toBeTruthy();
    expect(screen.getByText("Book now")).toBeTruthy();
    expect(screen.getByText("Form · Book an appointment")).toBeTruthy();
  });

  it("shows a filled-in form with its answers, and – for an empty one", () => {
    show(
      message({
        payload: { interactiveType: "form_reply" },
        interactive: {
          interactiveType: "form_reply",
          replyId: null,
          replyTitle: "Filled in a form"
        },
        form: {
          formId: "f1",
          name: "Get a callback",
          answers: [
            { label: "Your name", value: "Asha" },
            { label: "Best time to call", value: "Evening" },
            { label: "Anything to add?", value: "" }
          ]
        }
      })
    );
    expect(screen.getByText("Filled in: Get a callback")).toBeTruthy();
    expect(screen.getByText("Best time to call")).toBeTruthy();
    expect(screen.getByText("Evening")).toBeTruthy();
    expect(screen.getByText("Anything to add?")).toBeTruthy();
    expect(screen.getByText("–")).toBeTruthy();
    expect(screen.queryByText("Filled in a form")).toBe(null);
  });
});
