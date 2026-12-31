import { afterEach, describe, expect, it, vi } from "vitest";

import { dripJoinSentence, DRIP_TRIGGER_TEXT, JOINED_BY_LABEL } from "./drips";
import {
  disconnectText,
  formStateNote,
  importText,
  leadFormsLoginId,
  pageResultsText,
  leadDripRule,
  newLeadDripHref,
  pageChoiceProblem,
  waitingLine
} from "./leadForms";

const page = (changes = {}) => ({
  pageId: "1",
  name: "Emma's Linen House",
  connected: false,
  connectedElsewhere: false,
  canReadLeads: true,
  ...changes
});
const form = (changes = {}) => ({
  formId: "9",
  pageId: "1",
  name: "Spring offer",
  metaStatus: "ACTIVE",
  leadCount: 0,
  lastLeadAt: null,
  missing: false,
  tag: "Lead: Spring offer",
  drips: [],
  ...changes
});

afterEach(() => vi.unstubAllEnvs());

describe("lead forms", () => {
  it("takes the Facebook setup from the server first, then the app", () => {
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "");
    expect(leadFormsLoginId(null)).toBe("");
    expect(leadFormsLoginId(" 999 ")).toBe("999");
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "123");
    expect(leadFormsLoginId(null)).toBe("123");
    expect(leadFormsLoginId("999")).toBe("999");
  });

  it("words the connect results without claiming others connected", () => {
    expect(pageResultsText([{ connected: false }])).toEqual({
      title: "Your Page wasn't connected",
      description: "See why below."
    });
    expect(
      pageResultsText([{ connected: false }, { connected: false }]).title
    ).toBe("Your Pages weren't connected");
    expect(
      pageResultsText([{ connected: false }, { connected: true }])
    ).toEqual({
      title: "Some Pages weren't connected",
      description: "The others are connected."
    });
  });

  it("says why a Page can't be chosen", () => {
    expect(pageChoiceProblem(page())).toBeNull();
    expect(pageChoiceProblem(page({ connectedElsewhere: true }))).toBe(
      "Connected to another Whatching workspace"
    );
    expect(pageChoiceProblem(page({ canReadLeads: false }))).toBe(
      "Your Facebook account can't see this Page's leads"
    );
    expect(pageChoiceProblem(page({ connected: true }))).toBe(
      "Already connected"
    );
  });

  it("takes its numbers from the server's rules", () => {
    expect(leadDripRule(7)).toBe(
      "Only leads from the last 7 days. Past leads you import don't join."
    );
    expect(leadDripRule(1)).toMatch(/last 1 day\./);
    expect(importText(5000)).toBe(
      "Adds up to 5,000 past leads as contacts. They don't get automatic messages."
    );
  });

  it("words a form that isn't taking leads", () => {
    expect(formStateNote(form())).toBeNull();
    expect(formStateNote(form({ metaStatus: "ARCHIVED" }))).toBe("Archived");
    expect(formStateNote(form({ missing: true }))).toBe("Deleted in Facebook");
  });

  it("has plain lines for disconnecting, waiting and a new drip", () => {
    expect(disconnectText("Emma's Linen House")).toBe(
      "Stop getting leads from Emma's Linen House? Contacts already added stay."
    );
    expect(waitingLine(1)).toBe("1 lead is waiting to be added.");
    expect(waitingLine(12)).toBe("12 leads are waiting to be added.");
    expect(newLeadDripHref("9")).toBe("/drips/new?trigger=lead_form&form=9");
  });

  it("names a drip that starts on a lead form", () => {
    expect(DRIP_TRIGGER_TEXT.lead_form.label).toBe("Someone fills a lead form");
    expect(JOINED_BY_LABEL.lead_form).toBe("Lead form");
    expect(dripJoinSentence({ type: "lead_form", leadFormIds: [] })).toBe(
      "Starts when someone fills one of your lead forms"
    );
    expect(dripJoinSentence({ type: "lead_form", leadFormIds: ["9"] })).toBe(
      "Starts when someone fills the chosen lead form"
    );
  });
});

describe("ads that only bring form leads", () => {
  it("say so instead of 'No messages yet'", async () => {
    const { noMessagesText } = await import("./ads");
    expect(noMessagesText({ touchCount: 0, leadCount: 3 })).toBe(
      "Form leads only"
    );
    expect(noMessagesText({ touchCount: 0, leadCount: 0 })).toBe(
      "No messages yet"
    );
    expect(noMessagesText({ touchCount: 0 })).toBe("No messages yet");
  });
});

describe("a form's Welcome message words", () => {
  it("names the sending hours, follow-ups and a welcome drip", async () => {
    const { welcomeHelpLine, welcomeFollowUpsText } = await import(
      "./leadForms"
    );
    const { dripJoinShort } = await import("./drips");
    expect(
      welcomeHelpLine({ startHour: 9, endHour: 21, timezone: "Asia/Kolkata" })
    ).toBe(
      "Every new lead from this form gets this message right away, during your sending hours (9 am – 9 pm, India time)."
    );
    // Welcome messages go out any time (18 Dec).
    expect(
      welcomeHelpLine({ startHour: 0, endHour: 24, timezone: "Asia/Kolkata" })
    ).toBe("Every new lead from this form gets this message right away.");
    expect(welcomeHelpLine(null)).toBe(
      "Every new lead from this form gets this message right away."
    );
    expect(welcomeFollowUpsText(0)).toBe("");
    expect(welcomeFollowUpsText(1)).toBe("+ 1 follow-up");
    expect(welcomeFollowUpsText(3)).toBe("+ 3 follow-ups");
    expect(dripJoinShort({ type: "lead_form" }, "9")).toBe(
      "Welcome message for a lead form"
    );
    expect(dripJoinSentence({ type: "lead_form" }, "9")).toBe(
      "Welcome message for a lead form"
    );
    expect(dripJoinShort({ type: "lead_form" }, null)).toBe("From a lead form");
  });
});

describe("the compact tab's words", () => {
  it("counts leads and warns only when needed", async () => {
    const { leadCountText, leadWarningChips, LEAD_STATUS_SHORT } = await import(
      "@/lib/leadForms"
    );
    expect(leadCountText(1)).toBe("1 lead");
    expect(leadCountText(1200)).toBe("1,200 leads");
    expect(leadWarningChips({ checkPhone: 0, failed: 0 })).toEqual([]);
    expect(leadWarningChips({ checkPhone: 1, failed: 0 })).toEqual([
      "1 needs a phone check"
    ]);
    expect(leadWarningChips({ checkPhone: 3, failed: 2 })).toEqual([
      "3 need a phone check",
      "2 couldn't be read"
    ]);
    expect(LEAD_STATUS_SHORT.check_phone).toBe("Check phone");
  });
});
