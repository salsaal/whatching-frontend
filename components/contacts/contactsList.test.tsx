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

describe("Note on contact rows", () => {
  const withNote = (text: string) =>
    ({
      ...contact("s1", "Asha", null),
      note: { text, updatedBy: "u1", updatedAt: "2026-12-10T10:00:00.000Z" }
    }) as Subscriber;
  const list = (
    contacts: Subscriber[],
    extra: Partial<React.ComponentProps<typeof ContactsList>> = {}
  ) => (
    <ContactsList
      contacts={contacts}
      selectedIds={[]}
      allSelected={false}
      isLoading={false}
      canSelect={false}
      onToggle={vi.fn()}
      onToggleAll={vi.fn()}
      onOpen={vi.fn()}
      {...extra}
    />
  );

  it("shows the start of the note, or Add a note", () => {
    const long = "Prefers calls after 6 pm. ".repeat(6);
    render(
      list([withNote(long), contact("s2", "Ravi", null)], {
        canEditNote: true,
        onSaveNote: vi.fn()
      })
    );
    const [asha] = screen.getAllByLabelText("Note on Asha");
    const title = asha.getAttribute("title") || "";
    expect(title.startsWith("Prefers calls after 6 pm.")).toBe(true);
    expect(title.length).toBeLessThanOrEqual(81);
    expect(title.endsWith("…")).toBe(true);
    const [ravi] = screen.getAllByLabelText("Add a note on Ravi");
    expect(ravi.getAttribute("title")).toBe("Add a note");
  });

  it("shows Add note on every row for people who can edit", () => {
    render(
      list([contact("s2", "Ravi", null)], {
        canEditNote: true,
        onSaveNote: vi.fn()
      })
    );
    // The table and the phone card both have it, without hovering.
    expect(screen.getAllByLabelText("Add a note on Ravi")).toHaveLength(2);
    expect(screen.getByText("Add note")).toBeTruthy();
  });

  it("a blank note counts as none; no Add a note without edit rights", () => {
    render(list([withNote("   ")]));
    expect(screen.queryAllByLabelText(/note on Asha/i)).toHaveLength(0);
  });

  it("opens the note to edit and saves it, without opening the contact", async () => {
    const onSaveNote = vi.fn().mockResolvedValue({});
    const onOpen = vi.fn();
    render(
      list([contact("s2", "Ravi", null)], {
        canEditNote: true,
        onSaveNote,
        onOpen
      })
    );
    fireEvent.click(screen.getAllByLabelText("Add a note on Ravi")[0]);
    expect(onOpen).not.toHaveBeenCalled();
    const box = await screen.findByLabelText("Note", { selector: "textarea" });
    fireEvent.change(box, { target: { value: "  VIP customer " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() =>
      expect(onSaveNote).toHaveBeenCalledWith(
        expect.objectContaining({ _id: "s2" }),
        "VIP customer"
      )
    );
  });

  it("people who can't edit read the note", async () => {
    render(list([withNote("Call before noon")]));
    fireEvent.click(screen.getAllByLabelText("Note on Asha")[0]);
    // On the row (its first words) and in the open note.
    expect((await screen.findAllByText("Call before noon")).length).toBe(2); // the table row and the open note (phones show the icon);
    expect(screen.queryByRole("button", { name: /Edit|Add/ })).toBeNull();
  });
});
