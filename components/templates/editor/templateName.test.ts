import { describe, expect, it } from "vitest";

import { sanitizeTemplateName } from "@/components/templates/editor/templateDraft";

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
