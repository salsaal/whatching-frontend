import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { WhatsAppForm } from "@/client-api/types/forms.type";
import type { TemplateButton } from "@/client-api/types/templates.type";

// A template's "Fill in a form" button (Forms part 2).

vi.mock("next/link", () => ({
  default: ({
    children,
    href
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>
}));

const { buttonProblems, buttonsFromTemplate, composeTemplateComponents } =
  await import("@/components/templates/editor/templateDraft");
const { ButtonsEditor, FORM_BUTTON_PRICE_NOTE } = await import(
  "@/components/templates/editor/ButtonsEditor"
);
const { WhatsAppPreview } = await import(
  "@/components/whatsapp/WhatsAppPreview"
);
const { formForButton } = await import("@/hooks/useFormButtonChoices");

afterEach(() => cleanup());

const state = (buttons: Array<Record<string, unknown>>) =>
  ({
    name: "appointment_offer",
    templateType: "TEXT",
    headerFormat: "NONE",
    headerText: "",
    headerSample: "",
    headerExampleUrl: "",
    selectedMediaId: "",
    existingHeaderHandle: "",
    offerText: "",
    carouselCards: [],
    bodyText: "Book a time that suits you.",
    bodyExamples: {},
    footerText: "",
    supportsFooter: true,
    buttons
  }) as never;

describe("saving the button", () => {
  it("sends the form it opens, for the backend to swap in Meta's ID", () => {
    const components = composeTemplateComponents(
      state([{ type: "FLOW", text: " Book now ", formId: "f2" }])
    );
    expect(
      components.find((component) => component.type === "BUTTONS")?.buttons
    ).toEqual([{ type: "FLOW", text: "Book now", formId: "f2" }]);
  });

  it("reads back a button synced from Meta, with its flow_id", () => {
    const [button] = buttonsFromTemplate([
      {
        type: "FLOW",
        text: "Book now",
        flow_id: 1234567890,
        flow_action: "NAVIGATE",
        navigate_screen: "FORM"
      } as TemplateButton
    ]);
    expect(button).toEqual({
      type: "FLOW",
      text: "Book now",
      flow_id: 1234567890
    });
  });

  it("needs a form, and one per template", () => {
    expect(
      buttonProblems(state([{ type: "FLOW", text: "Book now" }]))
    ).toContain("Choose the form the button opens");
    expect(
      buttonProblems(
        state([
          { type: "FLOW", text: "Book now", formId: "f1" },
          { type: "FLOW", text: "Call me", formId: "f2" }
        ])
      )
    ).toContain("A template can have one form button");
    expect(
      buttonProblems(state([{ type: "FLOW", text: "Book now", formId: "f1" }]))
    ).toEqual([]);
  });
});

describe("the button in the editor", () => {
  const choices = {
    enabled: true,
    forms: [{ id: "f2", name: "Book an appointment" }],
    numberLabel: "+91 98765 43210"
  };

  it("picks a form published on the template's number, with the price note", () => {
    render(
      <ButtonsEditor
        buttons={[{ type: "FLOW", text: "Book now", formId: "f2" }]}
        onChange={vi.fn()}
        isCarousel={false}
        formChoices={choices}
      />
    );
    expect(
      screen.getByText(
        "Forms published on +91 98765 43210, this template's number.",
        { exact: false }
      )
    ).toBeTruthy();
    expect(screen.getByText(FORM_BUTTON_PRICE_NOTE)).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Form the button opens" })
        .textContent
    ).toContain("Book an appointment");
    // One per template: the add button is off and says why (its name).
    const add = screen.getByRole("button", { name: "1 form button max" });
    expect(add.textContent).toContain("Fill in a form");
    expect(add.hasAttribute("disabled")).toBe(true);
  });

  it("isn't offered on carousels, and is off on Basic", () => {
    const { unmount } = render(
      <ButtonsEditor
        buttons={[]}
        onChange={vi.fn()}
        isCarousel
        formChoices={choices}
      />
    );
    expect(screen.queryByRole("button", { name: /Fill in a form/ })).toBe(null);
    unmount();
    render(
      <ButtonsEditor
        buttons={[]}
        onChange={vi.fn()}
        isCarousel={false}
        formChoices={{ ...choices, enabled: false }}
      />
    );
    const add = screen.getByRole("button", {
      name: "Forms are on the Pro plan"
    });
    expect(add.textContent).toContain("Fill in a form");
    expect(add.hasAttribute("disabled")).toBe(true);
  });
});

describe("the preview", () => {
  const components = [
    { type: "BODY", text: "Book a time that suits you." },
    {
      type: "BUTTONS",
      buttons: [{ type: "FLOW", text: "Book now", formId: "f2" }]
    }
  ] as never;

  it("shows the button and which form it opens", () => {
    render(
      <WhatsAppPreview
        components={components}
        formNameFor={() => "Book an appointment"}
      />
    );
    expect(screen.getByText("Book now")).toBeTruthy();
    expect(screen.getByText("Form: Book an appointment")).toBeTruthy();
  });

  it("says it opens a form when the form isn't known", () => {
    render(<WhatsAppPreview components={components} />);
    expect(screen.getByText("Opens a form")).toBeTruthy();
  });
});

describe("naming the form behind a button", () => {
  const forms = [
    { id: "f1", name: "Get a callback", metaFlowIds: ["111"] },
    { id: "f2", name: "Book an appointment", metaFlowIds: ["222", "333"] }
  ] as WhatsAppForm[];

  it("matches Whatching's formId, or Meta's flow_id (a number)", () => {
    expect(formForButton(forms, { type: "FLOW", formId: "f1" })?.name).toBe(
      "Get a callback"
    );
    expect(formForButton(forms, { type: "FLOW", flow_id: 333 })?.name).toBe(
      "Book an appointment"
    );
    expect(formForButton(forms, { type: "FLOW", flow_id: 999 })).toBe(
      undefined
    );
    expect(formForButton(forms, { type: "URL", formId: "f1" })).toBe(undefined);
  });
});
