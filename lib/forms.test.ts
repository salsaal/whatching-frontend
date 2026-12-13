import { describe, expect, it } from "vitest";

import type { ChatMessage } from "@/client-api/types/chat.type";
import type {
  FormContent,
  FormField,
  WhatsAppForm
} from "@/client-api/types/forms.type";

import {
  answersLine,
  canAddFieldType,
  canChangeFieldType,
  changeFieldType,
  formOfMessage,
  formProblems,
  formStatusChips,
  isReadyOn,
  labelLimit,
  newField,
  numbersOnAccount,
  usedByLine
} from "./forms";

// The backend's ready-made "Get a callback".
const callback: FormContent = {
  name: "Get a callback",
  title: "Get a callback",
  intro: "Leave your details and we’ll call you back.",
  fields: [
    { key: "name", type: "name", label: "Your name", required: true },
    {
      key: "callback_phone",
      type: "phone",
      label: "Phone number",
      required: true
    },
    {
      key: "best_time",
      type: "choice",
      label: "Best time to call",
      required: true,
      options: ["Morning", "Afternoon", "Evening"]
    },
    {
      key: "callback_note",
      type: "long_text",
      label: "Anything to add?",
      required: false
    }
  ],
  submitText: "Request a callback",
  buttonText: "Fill in",
  messageText: "Want us to call you? Fill in this short form.",
  thankYouText: "Thanks! We’ll call you back soon.",
  addTags: []
};

const withField = (field: FormField) => ({
  ...callback,
  fields: [...callback.fields, field]
});

const form = (extra: Partial<WhatsAppForm> = {}) =>
  ({
    ...callback,
    id: "f1",
    kind: "callback",
    status: "published",
    hasUnpublishedChanges: false,
    readyEverywhere: true,
    notReadyOn: [],
    publishErrors: [],
    responseCount: 0,
    lastResponseAt: null,
    ...extra
  }) as WhatsAppForm;

const numbers = [
  { wabaId: "waba_1", displayPhoneNumber: "+91 98765 43210" },
  { wabaId: "waba_2", displayPhoneNumber: "+91 91234 56789" }
];

describe("the limits on each part", () => {
  it("gives each field type WhatsApp's label limit", () => {
    expect(labelLimit({ type: "short_text" })).toBe(20);
    expect(labelLimit({ type: "date" })).toBe(40);
    expect(labelLimit({ type: "multi_choice" })).toBe(30);
    expect(labelLimit({ type: "consent" })).toBe(120);
    expect(labelLimit({ type: "choice", options: ["A", "B"] })).toBe(30);
    // Over 20 choices it becomes a list to pick from: 20.
    expect(
      labelLimit({
        type: "choice",
        options: Array.from({ length: 21 }, (_, index) => `Choice ${index}`)
      })
    ).toBe(20);
  });

  it("has nothing to say about a ready-made form", () => {
    expect(formProblems(callback)).toEqual([]);
  });

  it("says what's wrong in the backend's words", () => {
    expect(
      formProblems({
        ...callback,
        fields: [
          {
            type: "short_text",
            label: "What would you like us to bring?",
            required: true
          }
        ]
      })
    ).toEqual([
      'The label "What would you like us to bring?" can be at most 20 characters (now 32).'
    ]);
    expect(formProblems({ ...callback, title: "" })[0]).toBe(
      "Give the form a title. Customers see it at the top of the form."
    );
    expect(formProblems({ ...callback, buttonText: "Fill in 👉" })).toContain(
      "The fill-in button can’t have emoji."
    );
    expect(
      formProblems(
        withField({
          type: "choice",
          label: "Size",
          required: true,
          options: ["Small", "small"]
        })
      )
    ).toEqual(['"Size" has the same choice twice.']);
    expect(
      formProblems(
        withField({
          type: "multi_choice",
          label: "Extras",
          required: true,
          options: ["Only one"]
        })
      )
    ).toEqual(['"Extras" needs at least 2 choices.']);
    expect(formProblems(withField(newField("name")))).toEqual([
      "A form can have one name field."
    ]);
    expect(formProblems({ ...callback, submitText: "x".repeat(36) })).toEqual([
      "The send button can be at most 35 characters (now 36)."
    ]);
  });

  it("allows one name field, five agree boxes and twenty fields", () => {
    expect(canAddFieldType(callback.fields, "name")).toBe(false);
    expect(canAddFieldType(callback.fields, "email")).toBe(true);
    const fiveAgree = Array.from({ length: 5 }, () => newField("consent"));
    expect(canAddFieldType(fiveAgree, "consent")).toBe(false);
    const twenty = Array.from({ length: 20 }, () => newField("short_text"));
    expect(canAddFieldType(twenty, "email")).toBe(false);
    // Changing a field's type isn't adding one.
    expect(canChangeFieldType(twenty, 3, "email")).toBe(true);
    expect(canChangeFieldType(callback.fields, 0, "name")).toBe(true);
    expect(canChangeFieldType(callback.fields, 1, "name")).toBe(false);
  });

  it("keeps the label and key when a field changes type", () => {
    const changed = changeFieldType(callback.fields[2], "multi_choice");
    expect(changed).toEqual({
      key: "best_time",
      type: "multi_choice",
      label: "Best time to call",
      required: true,
      options: ["Morning", "Afternoon", "Evening"]
    });
    expect(changeFieldType(callback.fields[2], "short_text").options).toBe(
      undefined
    );
  });
});

describe("how a form reads", () => {
  const numberName = (wabaId: string) => numbersOnAccount(wabaId, numbers);

  it("names its state in chips", () => {
    expect(formStatusChips(form({ status: "draft" }), numberName)).toEqual([
      { label: "Draft", tone: "neutral" }
    ]);
    expect(formStatusChips(form(), numberName)).toEqual([
      { label: "Ready", tone: "green" }
    ]);
    expect(
      formStatusChips(
        form({ readyEverywhere: false, notReadyOn: ["waba_2"] }),
        numberName
      )
    ).toEqual([{ label: "Not ready on +91 91234 56789", tone: "amber" }]);
    expect(
      formStatusChips(form({ hasUnpublishedChanges: true }), numberName)
    ).toEqual([
      { label: "Ready", tone: "green" },
      { label: "Changes not published", tone: "amber" }
    ]);
    expect(formStatusChips(form({ status: "retired" }), numberName)).toEqual([
      { label: "Retired", tone: "neutral" }
    ]);
  });

  it("shows numbers, never an account's ID", () => {
    expect(numbersOnAccount("waba_1", numbers)).toBe("+91 98765 43210");
    expect(numbersOnAccount("waba_9", numbers)).toBe("another WhatsApp number");
  });

  it("counts answers and says when the last came", () => {
    const now = new Date("2026-12-11T12:00:00");
    expect(answersLine(form(), now)).toBe("No answers yet");
    expect(
      answersLine(
        form({ responseCount: 12, lastResponseAt: "2026-12-11T09:00:00" }),
        now
      )
    ).toBe("12 answers · last today");
    expect(
      answersLine(
        form({ responseCount: 1, lastResponseAt: "2026-12-10T09:00:00" }),
        now
      )
    ).toBe("1 answer · last yesterday");
    expect(
      answersLine(
        form({ responseCount: 3, lastResponseAt: "2026-12-03T09:00:00" }),
        now
      )
    ).toBe("3 answers · last 3 Dec");
  });

  it("says which templates use it", () => {
    expect(usedByLine(form())).toBe("");
    expect(usedByLine(form({ usedByTemplates: ["appointment_offer"] }))).toBe(
      "Used by: appointment_offer"
    );
    expect(
      usedByLine(form({ usedByTemplates: ["appointment_offer", "diwali"] }))
    ).toBe("Used by: appointment_offer, diwali");
  });

  it("can be sent on a number only once ready there", () => {
    expect(isReadyOn(form(), "waba_1")).toBe(true);
    expect(isReadyOn(form({ notReadyOn: ["waba_1"] }), "waba_1")).toBe(false);
    expect(isReadyOn(form({ status: "draft" }), "waba_1")).toBe(false);
  });
});

describe("in a chat", () => {
  const message = (extra: Partial<ChatMessage>) =>
    ({ _id: "m1", payload: {}, ...extra }) as ChatMessage;

  it("reads a sent form and a filled-in one", () => {
    expect(
      formOfMessage(message({ form: { formId: "f1", name: "Get a callback" } }))
    ).toEqual({ formId: "f1", name: "Get a callback" });
    expect(
      formOfMessage(
        message({
          form: {
            formId: "f1",
            name: "Get a callback",
            answers: [{ label: "Best time to call", value: "Evening" }]
          }
        })
      )?.answers
    ).toEqual([{ label: "Best time to call", value: "Evening" }]);
    expect(formOfMessage(message({ form: null }))).toBe(null);
  });
});

describe("formsInGridOrder", () => {
  it("puts live forms first, booking forms first among them, then drafts", async () => {
    const { formsInGridOrder } = await import("@/lib/forms");
    const forms = [
      { id: "draft-table", kind: "table_booking" as const, status: "draft" },
      { id: "callback", kind: "callback" as const, status: "published" },
      { id: "old", kind: "feedback" as const, status: "retired" },
      { id: "draft", kind: "blank" as const, status: "draft" },
      {
        id: "live-booking",
        kind: "appointment_booking" as const,
        status: "published"
      }
    ];
    expect(formsInGridOrder(forms).map((form) => form.id)).toEqual([
      "live-booking",
      "callback",
      "draft-table",
      "draft",
      "old"
    ]);
  });
});
