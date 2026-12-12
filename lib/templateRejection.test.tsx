import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MessageTemplate } from "@/client-api/types/templates.type";
import TemplatesTable from "@/components/templates/TemplatesTable";
import { TemplateRejectionCallout } from "@/components/templates/TemplateRejection";
import {
  rejectionCodeText,
  splitLinks,
  templateRejection
} from "@/lib/templateRejection";
import {
  unnumberedVariables,
  unnumberedVariablesMessage
} from "@/lib/templateVariables";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(cleanup);

// Meta's words for a real INVALID_FORMAT rejection (7 Dec 2026).
const META_REASON =
  "Your template has incorrect parameters (e.g. parameters are missing brackets or parameter contains text instead of numerals).";
const META_RECOMMENDATION =
  "Make sure that your parameters have two curly brackets surrounding the numeral. Learn more about formatting in the message template guidelines https://developers.facebook.com/docs/whatsapp/message-templates/guidelines.";
const GUIDELINES_URL =
  "https://developers.facebook.com/docs/whatsapp/message-templates/guidelines";

const template = (extra: Partial<MessageTemplate>): MessageTemplate => ({
  _id: "t1",
  templateId: "meta-1",
  orgId: "org-1",
  name: "order_update",
  language: "en",
  category: "UTILITY",
  status: "REJECTED",
  components: [{ type: "BODY", text: "Hi {{1}}, your order is ready." }],
  createdAt: "2026-12-07T10:00:00Z",
  updatedAt: "2026-12-07T10:00:00Z",
  source: "meta",
  ...extra
});

describe("why Meta rejected a template", () => {
  it("uses Meta's own sentences first", () => {
    expect(
      templateRejection(
        template({
          rejectionReason: "INVALID_FORMAT",
          rejectionInfo: {
            reason: META_REASON,
            recommendation: META_RECOMMENDATION
          }
        })
      )
    ).toEqual({
      title: "Why WhatsApp rejected it",
      reason: META_REASON,
      recommendation: META_RECOMMENDATION
    });
  });

  it("puts Meta's code in words when that's all there is", () => {
    expect(
      templateRejection(template({ rejectionReason: "INVALID_FORMAT" }))?.reason
    ).toBe(
      "The format isn't accepted, often the variables. Write them as {{1}}, {{2}}."
    );
    expect(rejectionCodeText("INCORRECT_CATEGORY")).toBe(
      "WhatsApp thinks this template belongs in another category, usually Marketing."
    );
    expect(rejectionCodeText("TAG_CONTENT_MISMATCH")).toBe(
      "WhatsApp's reason: tag content mismatch"
    );
  });

  it("says nothing new without a reason, or when it isn't rejected", () => {
    expect(templateRejection(template({}))).toBe(null);
    expect(templateRejection(template({ rejectionReason: "NONE" }))).toBe(null);
    expect(
      templateRejection(
        template({ status: "APPROVED", rejectionReason: "INVALID_FORMAT" })
      )
    ).toBe(null);
  });

  it("explains a draft's failed submit, and a rejected draft", () => {
    expect(
      templateRejection(
        template({
          source: "draft",
          status: "DRAFT",
          rejectionReason: "Template name already exists in this language."
        })
      )
    ).toEqual({
      title: "Why it wasn't submitted",
      reason: "Template name already exists in this language.",
      recommendation: null
    });
    expect(
      templateRejection(
        template({
          source: "draft",
          status: "rejected",
          rejectionReason: "INCORRECT_CATEGORY"
        })
      )?.title
    ).toBe("Why WhatsApp rejected it");
    expect(
      templateRejection(template({ source: "draft", status: "DRAFT" }))
    ).toBe(null);
  });

  it("links web addresses, leaving the sentence's full stop out", () => {
    const parts = splitLinks(META_RECOMMENDATION);
    expect(parts.find((part) => part.href)?.href).toBe(GUIDELINES_URL);
    expect(parts.map((part) => part.text).join("")).toBe(META_RECOMMENDATION);
    expect(parts[parts.length - 1]).toEqual({ text: "." });
    expect(splitLinks("No links here.")).toEqual([{ text: "No links here." }]);
  });
});

describe("the reason on screen", () => {
  it("shows the reason and what to change above the edit form", () => {
    render(
      <TemplateRejectionCallout
        template={template({
          rejectionReason: "INVALID_FORMAT",
          rejectionInfo: {
            reason: META_REASON,
            recommendation: META_RECOMMENDATION
          }
        })}
      />
    );
    expect(screen.getByText("Why WhatsApp rejected it")).toBeTruthy();
    expect(screen.getByText(META_REASON)).toBeTruthy();
    expect(screen.getByText("What to change:")).toBeTruthy();
    const link = screen.getByRole("link", { name: GUIDELINES_URL });
    expect(link.getAttribute("href")).toBe(GUIDELINES_URL);
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("shows no box without a reason", () => {
    const { container } = render(
      <TemplateRejectionCallout template={template({})} />
    );
    expect(container.textContent).toBe("");
  });

  it("replaces the generic line on a rejected row, keeping it when there's no reason", () => {
    render(
      <TemplatesTable
        templates={[
          template({
            rejectionReason: "INVALID_FORMAT",
            rejectionInfo: { reason: META_REASON }
          }),
          template({
            _id: "t2",
            templateId: "meta-2",
            name: "old_rejection"
          })
        ]}
        isLoading={false}
        onOpen={vi.fn()}
        onDelete={vi.fn()}
        onDuplicate={vi.fn()}
      />
    );
    expect(screen.getAllByText(META_REASON).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("WhatsApp rejected this. Edit it and send it again.")
        .length
    ).toBeGreaterThan(0);
  });
});

describe("variables written as words", () => {
  it("finds {{word}} variables and says how to write them", () => {
    expect(
      unnumberedVariables(
        "Hi {{1}}, {{agency_name}} here. Ref {{ 2 }}.",
        "{{agency_name}} and {{city}}"
      )
    ).toEqual(["{{agency_name}}", "{{city}}"]);
    expect(unnumberedVariables("Hi {{1}}", undefined)).toEqual([]);
    expect(unnumberedVariablesMessage(["{{agency_name}}"])).toBe(
      "Write each variable as a number in double curly brackets, like {{1}} and {{2}}. Change {{agency_name}}."
    );
    expect(unnumberedVariablesMessage([])).toBe(null);
  });
});
