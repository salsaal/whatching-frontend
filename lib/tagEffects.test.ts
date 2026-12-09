import { describe, expect, it } from "vitest";

import { dripChangeLines, tagEffectHint } from "@/lib/tagEffects";

const effects = {
  VIP: {
    startsDrips: [{ id: "d1", name: "Welcome series" }],
    endsDrips: []
  },
  Bought: {
    startsDrips: [
      { id: "d2", name: "Thank you" },
      { id: "d3", name: "Review ask" }
    ],
    endsDrips: [{ id: "d4", name: "Linen Shirt follow-up" }]
  }
};

describe("what a tag does to drips", () => {
  it("says it under the tag in the picker", () => {
    expect(tagEffectHint(effects, "VIP")).toBe(
      "Starts the drip “Welcome series”"
    );
    expect(tagEffectHint(effects, "vip")).toBe(
      "Starts the drip “Welcome series”"
    );
    expect(tagEffectHint(effects, "Bought")).toBe(
      "Starts the drips “Thank you” and “Review ask”. Ends the drip “Linen Shirt follow-up” (its goal)"
    );
    expect(tagEffectHint(effects, "General")).toBe("");
    expect(tagEffectHint(undefined, "VIP")).toBe("");
  });

  it("says what changed after saving", () => {
    expect(
      dripChangeLines(
        [{ id: "d1", name: "Welcome series", paused: true }],
        [{ id: "d4", name: "Linen Shirt follow-up" }]
      )
    ).toEqual([
      "Added to the drip “Welcome series” (paused)",
      "Left the drip “Linen Shirt follow-up” (goal reached)"
    ]);
    expect(dripChangeLines()).toEqual([]);
  });
});
