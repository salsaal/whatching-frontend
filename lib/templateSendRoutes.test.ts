import { describe, expect, it } from "vitest";

import {
  quickReplyRoutesToSend,
  savedButtonPayloads
} from "@/lib/templateSend";

const buttons = [
  { index: 0, label: "Yes" },
  { index: 1, label: "No" }
];
const available = new Set(["flow-a", "flow-b"]);

describe("quick-reply buttons when sending a template", () => {
  it("needs no bot: nothing chosen sends no routes", () => {
    expect(
      quickReplyRoutesToSend({
        buttons,
        chosen: {},
        saved: {},
        availableKeys: new Set()
      })
    ).toEqual({ routes: [] });
  });

  it("leaves the template's own routes to the server when unchanged", () => {
    const saved = savedButtonPayloads({
      quickReplyRoutes: [
        { index: 0, triggerKey: "old-a" },
        { index: 1, triggerKey: "old-b" }
      ]
    });
    expect(saved).toEqual({ "0": "old-a", "1": "old-b" });
    // Even when the bot list can't be read (no Broadcasts access).
    expect(
      quickReplyRoutesToSend({
        buttons,
        chosen: saved,
        saved,
        availableKeys: new Set()
      })
    ).toEqual({ routes: [] });
  });

  it("sends a full new choice", () => {
    expect(
      quickReplyRoutesToSend({
        buttons,
        chosen: { "0": "flow-a", "1": "flow-b" },
        saved: {},
        availableKeys: available
      })
    ).toEqual({
      routes: [
        { index: 0, label: "Yes", triggerKey: "flow-a" },
        { index: 1, label: "No", triggerKey: "flow-b" }
      ]
    });
  });

  it("asks for every button or none", () => {
    const result = quickReplyRoutesToSend({
      buttons,
      chosen: { "0": "flow-a" },
      saved: {},
      availableKeys: available
    });
    expect("error" in result && result.error).toMatch(
      /each button starts, or none/
    );
  });

  it("refuses a choice that is no longer available", () => {
    const result = quickReplyRoutesToSend({
      buttons,
      chosen: { "0": "flow-a", "1": "gone" },
      saved: {},
      availableKeys: available
    });
    expect("error" in result).toBe(true);
  });
});
