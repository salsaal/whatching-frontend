import { describe, expect, it } from "vitest";

import { hasSourceInProgress } from "@/components/settings/KnowledgeBaseSection";

describe("knowledge sources polling", () => {
  it("keeps checking while a source is still being read", () => {
    expect(
      hasSourceInProgress([{ status: "ready" }, { status: "pending" }])
    ).toBe(true);
    expect(hasSourceInProgress([{ status: "processing" }])).toBe(true);
  });
  it("stops once every source is ready or failed", () => {
    expect(
      hasSourceInProgress([{ status: "ready" }, { status: "failed" }])
    ).toBe(false);
    expect(hasSourceInProgress([])).toBe(false);
    expect(hasSourceInProgress(undefined)).toBe(false);
  });
});
