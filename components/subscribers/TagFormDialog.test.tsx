import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Tag } from "@/client-api/types/tags.type";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;

const { default: TagFormDialog } = await import(
  "@/components/subscribers/TagFormDialog"
);

const AI_HELP =
  "The AI reads this to decide who gets the tag. Say who should have it.";

const aiTag = (overrides: Partial<Tag> = {}): Tag =>
  ({
    id: "tag-1",
    name: "Hot lead",
    description: "Asked about the price of the Linen Shirt",
    mode: "bot_decides",
    channelScope: "all",
    cooldownSeconds: 3600,
    automation: { trigger: "ai", confidenceThreshold: 0.7 },
    ...overrides
  }) as Tag;

const renderDialog = (tag: Tag | null = null) => {
  const onSave = vi.fn();
  render(
    <TagFormDialog
      open
      tag={tag}
      isSaving={false}
      onOpenChange={vi.fn()}
      onSave={onSave}
    />
  );
  return onSave;
};

const saveButton = () =>
  screen.getByRole("button", { name: /^(Save|Add tag)$/ }) as HTMLButtonElement;
const note = () =>
  screen.getByRole("textbox", { name: /What this tag means|Note/ });

const chooseWhen = (label: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "When" }), {
    key: "Enter"
  });
  fireEvent.click(screen.getByRole("option", { name: label }));
};

afterEach(cleanup);

describe("the tag dialog's note", () => {
  it("is an optional team note on a plain tag", () => {
    const onSave = renderDialog();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "VIP" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));

    expect(screen.getByLabelText("Note (only your team sees it)")).toBeTruthy();
    expect(screen.queryByText(AI_HELP)).toBeNull();
    expect(saveButton().disabled).toBe(false);

    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "VIP", description: undefined })
    );
  });

  it("stays optional when words add the tag", () => {
    const onSave = renderDialog();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Price ask" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    fireEvent.click(screen.getByRole("switch", { name: "Add automatically" }));
    fireEvent.change(screen.getByLabelText("Add when a message contains"), {
      target: { value: "price" }
    });

    expect(screen.getByLabelText("Note (only your team sees it)")).toBeTruthy();
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "bot_decides",
        automation: expect.objectContaining({ trigger: "keyword" })
      })
    );
  });

  it("moves into the AI box, is required, and keeps what was typed", () => {
    const onSave = renderDialog();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Hot lead" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    fireEvent.change(screen.getByLabelText("Note (only your team sees it)"), {
      target: { value: "Wants the Linen Shirt" }
    });
    fireEvent.click(screen.getByRole("switch", { name: "Add automatically" }));
    chooseWhen("The AI decides from the chat");

    // One note field, now labelled for the AI, with the same text.
    expect(screen.queryByLabelText("Note (only your team sees it)")).toBeNull();
    const field = screen.getByLabelText("What this tag means");
    expect((field as HTMLTextAreaElement).value).toBe("Wants the Linen Shirt");
    expect((field as HTMLTextAreaElement).required).toBe(true);
    expect(screen.getByText(AI_HELP)).toBeTruthy();

    // Empty: Save is off, with the help still shown.
    fireEvent.change(field, { target: { value: "  " } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText(AI_HELP)).toBeTruthy();

    fireEvent.change(field, {
      target: { value: "Asked about the price or delivery" }
    });
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Asked about the price or delivery",
        automation: expect.objectContaining({ trigger: "ai" })
      })
    );
  });

  it("shows an AI tag's note in the AI box when editing", () => {
    renderDialog(aiTag());
    const field = screen.getByLabelText(
      "What this tag means"
    ) as HTMLTextAreaElement;
    expect(field.value).toBe("Asked about the price of the Linen Shirt");
    expect(saveButton().disabled).toBe(false);

    // Turning the AI off keeps the text, back as a team note.
    fireEvent.click(screen.getByRole("switch", { name: "Add automatically" }));
    expect(
      (
        screen.getByLabelText(
          "Note (only your team sees it)"
        ) as HTMLTextAreaElement
      ).value
    ).toBe("Asked about the price of the Linen Shirt");
  });

  it("says why Save is off when Advanced is closed", () => {
    renderDialog(aiTag({ description: "" }));
    expect(saveButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(
      screen.getByText(/Open Advanced and write what this tag means/)
    ).toBeTruthy();
  });

  it("stops at 280 characters, with a counter near the end", () => {
    renderDialog(aiTag());
    expect(note().getAttribute("maxlength")).toBe("280");
    expect(screen.queryByText(/\/280$/)).toBeNull();
    fireEvent.change(note(), { target: { value: "a".repeat(260) } });
    expect(screen.getByText("260/280")).toBeTruthy();
  });

  it("clears a saved note when it's emptied on edit", () => {
    const onSave = renderDialog({
      id: "tag-2",
      name: "VIP",
      description: "Big spenders",
      mode: "manual",
      channelScope: "all"
    } as Tag);
    fireEvent.change(screen.getByLabelText("Note (only your team sees it)"), {
      target: { value: "" }
    });
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ description: "" })
    );
  });
});
