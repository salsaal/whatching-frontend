import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ContactNoteBox,
  noteEditedLine
} from "@/components/contacts/ContactNote";
import { useAuthStore } from "@/stores/authStore";

afterEach(cleanup);
beforeEach(() => {
  useAuthStore.setState({ user: { _id: "u1", name: "Zaki" } } as never);
});

describe("the team's note on a contact", () => {
  it("says who edited it last", () => {
    const at = "2026-12-03T10:00:00.000Z";
    expect(
      noteEditedLine(
        {
          text: "VIP",
          updatedBy: { _id: "u2", name: "Olivia" },
          updatedAt: at
        },
        "u1"
      )
    ).toBe("Edited by Olivia, 3 Dec");
    expect(
      noteEditedLine({ text: "VIP", updatedBy: "u1", updatedAt: at }, "u1")
    ).toBe("Edited by you, 3 Dec");
    expect(noteEditedLine({ text: "VIP", updatedBy: "u9" }, "u1")).toBe("");
    expect(noteEditedLine(null)).toBe("");
  });

  it("is edited in place and saved", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ContactNoteBox note={null} canEdit onSave={onSave} />);
    fireEvent.click(screen.getByText("Add"));
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), {
      target: { value: "  Prefers calls after 6 pm  " }
    });
    expect(screen.getByText("Only your team sees this.")).toBeTruthy();
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith("Prefers calls after 6 pm")
    );
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull()
    );
  });

  it("won't save past 2,000 characters", () => {
    render(<ContactNoteBox note={{ text: "Old" }} canEdit onSave={vi.fn()} />);
    fireEvent.click(screen.getByText("Edit"));
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), {
      target: { value: "x".repeat(2001) }
    });
    expect(screen.getByText("2,001 / 2,000")).toBeTruthy();
    expect(
      (screen.getByText("Save").closest("button") as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("is read-only without the right access", () => {
    render(
      <ContactNoteBox
        note={{ text: "Wholesale buyer" }}
        canEdit={false}
        onSave={vi.fn()}
      />
    );
    expect(screen.getByText("Wholesale buyer")).toBeTruthy();
    expect(screen.queryByText("Edit")).toBeNull();
  });
});
