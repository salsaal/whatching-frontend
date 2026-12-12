import { describe, expect, it } from "vitest";

import type { TemplateUsage } from "@/client-api/types/templates.type";
import {
  usageCountText,
  usageLinks,
  usageSaveText,
  usageTotal
} from "@/lib/templateUsage";

const usage: TemplateUsage = {
  broadcasts: [
    { id: "b1", name: "Diwali", status: "scheduled", statusText: "scheduled" },
    { id: "b2", name: "Restock", status: "draft", statusText: "draft" }
  ],
  drips: [{ id: "d1", name: "Welcome", status: "active" }],
  storeMessages: [],
  total: 3
};

describe("what uses a template", () => {
  it("counts in words", () => {
    expect(usageCountText(usage)).toBe("2 broadcasts and 1 drip");
    expect(
      usageCountText({ ...usage, storeMessages: ["Order confirmed"] })
    ).toBe("2 broadcasts, 1 drip and 1 Store message");
    expect(usageCountText(null)).toBe("");
    expect(usageTotal(usage)).toBe(3);
    expect(usageTotal(undefined)).toBe(0);
  });

  it("asks before saving with the spec's words", () => {
    expect(usageSaveText(usage)).toBe(
      "This template is used by 2 broadcasts and 1 drip. After you save, WhatsApp reviews the change, usually within minutes to a day. Messages using it wait until it's approved again."
    );
  });

  it("links each use", () => {
    expect(
      usageLinks({ ...usage, storeMessages: ["Order confirmed"] }).map(
        (link) => link.href
      )
    ).toEqual(["/broadcasts/b1", "/broadcasts/b2", "/drips/d1", "/store"]);
  });
});
