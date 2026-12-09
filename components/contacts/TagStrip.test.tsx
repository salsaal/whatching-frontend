import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from "vitest";

import type { Tag } from "@/client-api/types/tags.type";
import { TagStrip } from "@/components/contacts/TagStrip";

const tag = (name: string): Tag =>
  ({ id: name, name, contactCount: 3 }) as unknown as Tag;

// jsdom has no layout: say the fourth chip on wraps to a second row.
const offsetTop = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "offsetTop"
);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      const siblings = this.parentElement
        ? Array.from(this.parentElement.children)
        : [];
      return siblings.indexOf(this) >= 3 ? 40 : 0;
    }
  });
});
afterAll(() => {
  if (offsetTop)
    Object.defineProperty(HTMLElement.prototype, "offsetTop", offsetTop);
});
afterEach(cleanup);

const renderStrip = (selected: string[] = []) =>
  render(
    <TagStrip
      tags={["VIP", "Diwali", "Wholesale", "Mumbai", "Repeat"].map(tag)}
      selected={selected}
      canManage={false}
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />
  );

describe("the tag row", () => {
  it("shows one row, with +N more for the rest", () => {
    renderStrip();
    const more = screen.getByRole("button", { name: "+2 more" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(
      screen
        .getByRole("button", { name: "Show fewer" })
        .getAttribute("aria-expanded")
    ).toBe("true");
  });

  it("says when a hidden tag is picked", () => {
    renderStrip(["Repeat"]);
    expect(
      screen.getByRole("button", { name: "+2 more (1 picked)" })
    ).toBeTruthy();
  });
});
