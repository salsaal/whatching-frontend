import { describe, expect, it } from "vitest";

import {
  buttonsFromTemplate,
  sanitizeTemplateName
} from "@/components/templates/editor/templateDraft";
import type { TemplateButton } from "@/client-api/types/templates.type";

describe("template names in WhatsApp's format", () => {
  it("follows the server's rule", () => {
    expect(sanitizeTemplateName("Diwali Offer!")).toBe("diwali_offer");
    expect(sanitizeTemplateName("  summer-sale -- 2026 ")).toBe(
      "summer_sale_2026"
    );
    expect(sanitizeTemplateName("__order__ready__")).toBe("order_ready");
    expect(sanitizeTemplateName("नमस्ते !!")).toBe("");
  });
});

describe("a website button's sample", () => {
  it("becomes a full link when only the {{1}} part was saved", () => {
    const [button] = buttonsFromTemplate([
      {
        type: "URL",
        text: "Complete my order",
        url: "https://shop.example.com/?whatching_cart={{1}}",
        example: ["a1b2c3d4e5f6"]
      } as TemplateButton
    ]);
    expect(button.sample).toBe(
      "https://shop.example.com/?whatching_cart=a1b2c3d4e5f6"
    );
    const [full] = buttonsFromTemplate([
      {
        type: "URL",
        text: "Track",
        url: "https://shop.example.com/track/{{1}}",
        example: ["https://shop.example.com/track/42"]
      } as TemplateButton
    ]);
    expect(full.sample).toBe("https://shop.example.com/track/42");
  });
});
