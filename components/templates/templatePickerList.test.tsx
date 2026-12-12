import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MessageTemplate } from "@/client-api/types/templates.type";
import {
  templateCanBeSent,
  TemplatePickerList
} from "@/components/templates/TemplatePickerList";

const template = (
  name: string,
  components: MessageTemplate["components"]
): MessageTemplate =>
  ({
    _id: name,
    templateId: name,
    orgId: "org",
    name,
    language: "en",
    category: "MARKETING",
    status: "APPROVED",
    components: [{ type: "BODY", text: `Hi from ${name}` }, ...components],
    createdAt: "",
    updatedAt: ""
  }) as MessageTemplate;

const text = template("order_update", []);
const image = template("menu", [{ type: "HEADER", format: "IMAGE" }]);
const carousel = template("cards", [{ type: "CAROUSEL", cards: [] }]);
const offer = template("sale", [{ type: "LIMITED_TIME_OFFER" }]);
const location = template("shop", [{ type: "HEADER", format: "LOCATION" }]);

afterEach(cleanup);

describe("templates that can be sent from the app", () => {
  it("leaves out carousel, offer and location templates", () => {
    expect(templateCanBeSent(text)).toBe(true);
    expect(templateCanBeSent(image)).toBe(true);
    expect(templateCanBeSent(carousel)).toBe(false);
    expect(templateCanBeSent(offer)).toBe(false);
    expect(templateCanBeSent(location)).toBe(false);
  });

  it("lists only sendable ones, and says why the rest are missing", () => {
    render(
      <TemplatePickerList
        templates={[text, carousel, offer, location]}
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByText("order_update")).toBeTruthy();
    expect(screen.queryByText("cards")).toBeNull();
    expect(
      screen.getByText(
        "3 carousel, offer or location templates aren't listed: they can't be sent from here yet."
      )
    ).toBeTruthy();
  });
});
