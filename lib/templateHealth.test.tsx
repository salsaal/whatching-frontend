import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  MessageTemplate,
  TemplateHealth
} from "@/client-api/types/templates.type";
import TemplatesTable from "@/components/templates/TemplatesTable";
import {
  isTemplateHealthWarning,
  pausedUntilWords,
  templateHealthDot,
  templateHealthLine
} from "@/lib/templateHealth";

const LOW = "Some people are blocking or reporting this. Meta may pause it.";
const PAUSED =
  "Paused by WhatsApp because many people blocked or reported it. It comes back on its own.";

const health = (overrides: Partial<TemplateHealth>): TemplateHealth => ({
  state: "good",
  score: "GREEN",
  text: null,
  pausedUntil: null,
  ...overrides
});

const template = (extra: Partial<MessageTemplate>): MessageTemplate => ({
  _id: "t1",
  orgId: "org-1",
  templateId: "meta-1",
  name: "linen_shirt_offer",
  language: "en_US",
  category: "MARKETING",
  status: "APPROVED",
  components: [{ type: "BODY", text: "10% off the Linen Shirt." }],
  createdAt: "",
  updatedAt: "",
  ...extra
});

afterEach(cleanup);

describe("template health words", () => {
  const now = new Date(2026, 11, 8, 15, 40);

  it("says when a pause should end, in the viewer's time", () => {
    expect(
      pausedUntilWords(new Date(2026, 11, 8, 18, 40).toISOString(), now)
    ).toBe("6:40 pm");
    expect(
      pausedUntilWords(new Date(2026, 11, 9, 1, 10).toISOString(), now)
    ).toBe("tomorrow, 1:10 am");
    // Already past: no time, it may be back any moment.
    expect(
      pausedUntilWords(new Date(2026, 11, 8, 12, 0).toISOString(), now)
    ).toBe("");
    expect(
      templateHealthLine(
        health({
          state: "paused",
          text: PAUSED,
          pausedUntil: new Date(2026, 11, 8, 18, 40).toISOString()
        }),
        now
      )
    ).toBe(`${PAUSED} Paused until about 6:40 pm.`);
    expect(templateHealthLine(health({}), now)).toBe("");
  });

  it("warns for low, very low and paused only", () => {
    expect(isTemplateHealthWarning(health({ state: "low" }))).toBe(true);
    expect(isTemplateHealthWarning(health({ state: "very_low" }))).toBe(true);
    expect(isTemplateHealthWarning(health({ state: "paused" }))).toBe(true);
    expect(isTemplateHealthWarning(health({ state: "good" }))).toBe(false);
    expect(isTemplateHealthWarning(health({ state: "disabled" }))).toBe(false);
    expect(isTemplateHealthWarning(undefined)).toBe(false);
  });

  it("colours the dot from health, or the older quality field", () => {
    expect(templateHealthDot({ health: health({ state: "low" }) })?.label).toBe(
      "Low"
    );
    expect(
      templateHealthDot({ health: health({ state: "unknown" }) }).label
    ).toBe("Not rated yet");
    expect(templateHealthDot({}).label).toBe("Not rated yet");
    expect(templateHealthDot({ qualityScore: { score: "RED" } })?.label).toBe(
      "Very low"
    );
  });
});

describe("the templates list", () => {
  it("shows the health line under the name, once", () => {
    render(
      <TemplatesTable
        templates={[
          template({
            health: health({ state: "low", score: "YELLOW", text: LOW })
          }),
          template({
            _id: "t2",
            templateId: "meta-2",
            name: "paused_offer",
            status: "PAUSED",
            health: health({ state: "paused", score: "RED", text: PAUSED })
          })
        ]}
        isLoading={false}
        onOpen={vi.fn()}
        onDelete={vi.fn()}
        onDuplicate={vi.fn()}
      />
    );
    // Table and phone cards each show it.
    expect(screen.getAllByText(LOW)).toHaveLength(2);
    expect(screen.getAllByText(PAUSED)).toHaveLength(2);
    expect(
      screen.getAllByLabelText("WhatsApp's rating: Low").length
    ).toBeGreaterThan(0);
    // The health line says it's paused; the older hint isn't repeated.
    expect(
      screen.queryByText(
        "Paused by WhatsApp for low engagement. It may resume automatically."
      )
    ).toBeNull();
  });
});

describe("the template picker", () => {
  it("shows every template's rating, with a warning line when low", async () => {
    const { TemplatePickerList } = await import(
      "@/components/templates/TemplatePickerList"
    );
    render(
      <TemplatePickerList
        templates={[
          template({ templateId: "a", name: "welcome" }),
          template({
            templateId: "b",
            name: "offer",
            health: health({
              state: "low",
              score: "YELLOW",
              text: "Some people are blocking this template."
            })
          })
        ]}
        onSelect={() => undefined}
      />
    );
    expect(screen.getByText("Not rated yet")).toBeTruthy();
    expect(screen.getByText("Low")).toBeTruthy();
    expect(
      screen.getByText("Some people are blocking this template.")
    ).toBeTruthy();
  });
});
