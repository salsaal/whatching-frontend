import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Subscriber } from "@/client-api/types/subscribers.type";
import { ContactsList } from "@/components/contacts/ContactsList";

afterEach(cleanup);

const contact = (id: string, firstName: string, chat: Subscriber["chat"]) =>
  ({
    _id: id,
    orgId: "org-1",
    firstName,
    phoneNumber: "919800000000",
    tags: [],
    chat,
    createdAt: "",
    updatedAt: ""
  }) as unknown as Subscriber;

describe("Open chat on contact rows", () => {
  it("goes to the contact's chats, without opening the contact", () => {
    const onOpen = vi.fn();
    render(
      <ContactsList
        contacts={[
          contact("s1", "Asha", {
            conversationId: "c1",
            channel: "whatsapp",
            lastMessageAt: "2026-12-03T10:00:00.000Z"
          }),
          contact("s2", "Ravi", null)
        ]}
        selectedIds={[]}
        allSelected={false}
        isLoading={false}
        canSelect={false}
        onToggle={vi.fn()}
        onToggleAll={vi.fn()}
        onOpen={onOpen}
      />
    );
    const [asha] = screen.getAllByLabelText("Open chat with Asha");
    expect(asha.getAttribute("href")).toBe("/conversations?contact=s1");
    fireEvent.click(asha);
    expect(onOpen).not.toHaveBeenCalled();
    // No chat yet: the same place, which offers Send a template.
    const [ravi] = screen.getAllByLabelText("No chat with Ravi yet");
    expect(ravi.getAttribute("href")).toBe("/conversations?contact=s2");
  });
});
