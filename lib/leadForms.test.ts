import { afterEach, describe, expect, it, vi } from "vitest";

import { dripJoinSentence, DRIP_TRIGGER_TEXT, JOINED_BY_LABEL } from "./drips";
import {
  disconnectText,
  formStateNote,
  importText,
  isLeadFormsEnabled,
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
  it("stays hidden until the Facebook setup is there", () => {
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "");
    expect(isLeadFormsEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_META_LEAD_FORMS_CONFIG_ID", "123");
    expect(isLeadFormsEnabled()).toBe(true);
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
      "Only people who ticked every tick-box on your form, and only within 7 days of filling it."
    );
    expect(leadDripRule(1)).toMatch(/within 1 day of/);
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
