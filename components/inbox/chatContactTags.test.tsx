import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const updateConversationContact = vi.fn();
vi.mock("@/client-api/functions/chat", () => ({
  updateConversationContact: (input: unknown) =>
    updateConversationContact(input)
}));
vi.mock("@/client-api/functions/subscribers", () => ({
  getTags: () =>
    Promise.resolve({
      status: "success",
      data: {
        tags: [
          { id: "t1", name: "VIP" },
          { id: "t2", name: "Wholesale" }
        ]
      }
    }),
  getTagEffects: () =>
    Promise.resolve({
      status: "success",
      data: {
        tags: {
          VIP: {
            startsDrips: [{ id: "d1", name: "Welcome series" }],
            endsDrips: []
          }
        }
      }
    })
}));
const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError }
}));

const { ChatContactTags } = await import("@/components/inbox/ChatContactTags");
const { useOrganizationStore } = await import("@/stores/organizationStore");

const renderTags = (tags: string[], canEdit = true) =>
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
      <ChatContactTags conversationId="c1" tags={tags} canEdit={canEdit} />
    </QueryClientProvider>
  );

const answer = (tags: string[], startsDrips: unknown[] = []) => ({
  status: "success",
  data: {
    conversation: { _id: "c1", subscriberId: { _id: "s1", tags } },
    startsDrips,
    endsDrips: []
  }
});

beforeEach(() => {
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Linen House" }
  } as never);
  updateConversationContact.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});
afterEach(cleanup);

describe("tags from the chat", () => {
  it("adds a tag, says which drip it starts before and after", async () => {
    updateConversationContact.mockResolvedValue(
      answer(["General", "VIP"], [{ id: "d1", name: "Welcome series" }])
    );
    renderTags(["General"]);
    fireEvent.click(screen.getByText("Add tag"));
    await waitFor(() =>
      expect(screen.getByText("Starts the drip “Welcome series”")).toBeTruthy()
    );
    fireEvent.click(screen.getByText("VIP"));
    await waitFor(() =>
      expect(updateConversationContact).toHaveBeenCalledWith({
        conversationId: "c1",
        payload: { addTags: ["VIP"] }
      })
    );
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "Added to the drip “Welcome series”"
      )
    );
  });

  it("removes a tag and shows what the server kept", async () => {
    updateConversationContact.mockResolvedValue(answer(["General"]));
    renderTags(["Wholesale"]);
    fireEvent.click(screen.getByLabelText("Remove Wholesale"));
    await waitFor(() =>
      expect(updateConversationContact).toHaveBeenCalledWith({
        conversationId: "c1",
        payload: { removeTags: ["Wholesale"] }
      })
    );
    await waitFor(() => expect(screen.getByText("General")).toBeTruthy());
  });

  it("puts the tags back and says why when it fails", async () => {
    updateConversationContact.mockRejectedValue({
      response: { data: { message: 'There\'s no tag called "VIP" yet.' } }
    });
    renderTags(["Wholesale"]);
    fireEvent.click(screen.getByLabelText("Remove Wholesale"));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'There\'s no tag called "VIP" yet.'
      )
    );
    expect(screen.getByText("Wholesale")).toBeTruthy();
  });

  it("is read-only for people who can't reply", () => {
    renderTags(["VIP"], false);
    expect(screen.getByText("VIP")).toBeTruthy();
    expect(screen.queryByText("Add tag")).toBeNull();
    expect(screen.queryByLabelText("Remove VIP")).toBeNull();
  });
});
