import { describe, expect, it } from "vitest";

import { getStartSteps } from "@/components/bot/StartSteps";
import { joinWords } from "@/components/bot/KeywordsSection";
import { spamPresetLabel } from "@/components/bot/SpamProtectionPresets";
import { getAiStatus } from "@/lib/aiStatus";

const base = {
  isAiOn: true,
  isBotOn: true,
  isNothingLive: false,
  readyCount: 2
};

describe("getAiStatus", () => {
  it("says off first", () => {
    expect(getAiStatus({ ...base, isAiOn: false, isBotOn: false })).toEqual({
      text: "Off. People only get your flow's replies.",
      tone: "muted"
    });
  });
  it("points to the bot switch, then to Flows", () => {
    expect(getAiStatus({ ...base, isBotOn: false }).link?.href).toBe(
      "/bot/settings"
    );
    expect(getAiStatus({ ...base, isNothingLive: true }).link?.href).toBe(
      "/bot/flows"
    );
  });
  it("asks for a source when none is ready", () => {
    expect(getAiStatus({ ...base, readyCount: 0 }).tone).toBe("warning");
  });
  it("counts sources when working", () => {
    expect(getAiStatus({ ...base, readyCount: 1 }).text).toBe(
      "On. Answers from 1 source when your flow has no reply."
    );
  });
});

describe("getStartSteps", () => {
  it("ticks what's done", () => {
    expect(
      getStartSteps({ hasFlow: true, isLive: false, isAiOn: false }).map(
        (step) => step.done
      )
    ).toEqual([true, false, false]);
  });
});

describe("small helpers", () => {
  it("names spam presets", () => {
    expect(spamPresetLabel(5, 30)).toBe("Strict");
    expect(spamPresetLabel(7, 13)).toBe("Custom");
  });
  it("joins words", () => {
    expect(joinWords(["STOP"])).toBe("STOP");
    expect(joinWords(["STOP", "OPT OUT", "OPTOUT"])).toBe(
      "STOP, OPT OUT and OPTOUT"
    );
  });
});
