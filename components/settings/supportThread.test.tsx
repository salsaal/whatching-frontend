import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SupportRequest } from "@/client-api/types/organizations.type";

const reply = vi.fn();
vi.mock("@/client-api/functions/organizations", () => ({
  replyToSupportRequest: (args: unknown) => reply(args)
}));

const { SupportRequestThread, supportRepliesLine } = await import(
  "@/components/settings/SupportRequestThread"
);

const request: SupportRequest = {
  _id: "s1",
  category: "technical",
  priority: "normal",
  status: "resolved",
  subject: "Broadcast stuck on Sending",
  message: "My broadcast to 200 people has been sending for an hour.",
  createdAt: "2026-12-17T09:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
  replies: [
    {
      from: "support",
      authorName: "James",
      message: "It's moving again now. Sorry about that!",
      createdAt: "2026-12-17T10:00:00.000Z"
    }
  ],
  lastReplyFrom: "support"
};

afterEach(cleanup);

describe("a help request's replies", () => {
  it("shows support's answer and sends a reply", async () => {
    reply.mockResolvedValue({ data: { supportRequest: request } });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SupportRequestThread request={request} onOpenChange={vi.fn()} />
      </QueryClientProvider>
    );
    expect(
      screen.getByText("It's moving again now. Sorry about that!")
    ).toBeTruthy();
    expect(
      screen.getByText("Resolved. Write back if you still need help.")
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Your reply"), {
      target: { value: "Thanks, all good now." }
    });
    fireEvent.click(screen.getByRole("button", { name: /Send reply/ }));
    await waitFor(() =>
      expect(reply).toHaveBeenCalledWith({
        supportRequestId: "s1",
        message: "Thanks, all good now."
      })
    );
  });

  it("counts the replies on the list", () => {
    expect(supportRepliesLine(request)).toBe("1 reply");
    expect(supportRepliesLine({ ...request, replies: [] })).toBe(
      "No replies yet"
    );
  });
});
