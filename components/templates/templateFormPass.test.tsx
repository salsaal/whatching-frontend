import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  MessageTemplate,
  TemplateUsage
} from "@/client-api/types/templates.type";

// The Templates pass (backend dbcf0f1): Used in, edit limits, names as
// words, translations.

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};
window.scrollTo = () => {};

const api = vi.hoisted(() => ({
  updateApprovedTemplate: vi.fn(),
  createTemplate: vi.fn(),
  createDraftTemplate: vi.fn(),
  updateDraftTemplate: vi.fn(),
  submitDraftTemplate: vi.fn(),
  getAllTemplates: vi.fn(),
  getAllDraftTemplates: vi.fn()
}));
const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  query: {},
  pathname: "/templates/x",
  events: { on: vi.fn(), off: vi.fn() }
}));

vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  )
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}));
vi.mock("nuqs", async () => {
  const { useState } = await import("react");
  return {
    parseAsString: { withDefault: () => ({}) },
    useQueryState: (key: string) => {
      const [value, setValue] = useState(
        key === "category" ? "MARKETING" : "en_US"
      );
      return [value, async (next: string) => setValue(next)];
    }
  };
});
vi.mock("@/client-api/functions/templates", () => api);
vi.mock("@/client-api/functions/media", () => ({ getMediaById: vi.fn() }));
vi.mock("@/hooks/useLeaveWarning", () => ({ useLeaveWarning: () => {} }));
vi.mock("@/hooks/useCurrentMembership", () => ({
  useCurrentMembership: () => ({ can: () => true })
}));
vi.mock("@/hooks/useTemplateNumber", () => ({
  useTemplateNumber: () => ({
    choices: [],
    phoneNumberId: "",
    number: null,
    choose: vi.fn(),
    ready: true
  })
}));
vi.mock("@/hooks/useFormButtonChoices", () => ({
  useFormButtonChoices: () => ({
    enabled: false,
    forms: [],
    formNameFor: () => null
  })
}));

const { default: TemplateCreateForm } = await import(
  "@/components/templates/TemplateCreateForm"
);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const approved = (extra: Partial<MessageTemplate> = {}): MessageTemplate => ({
  _id: "t1",
  templateId: "tpl-1",
  orgId: "org-1",
  name: "diwali_offer",
  language: "en_US",
  category: "MARKETING",
  status: "APPROVED",
  components: [{ type: "BODY", text: "Hello there, our sale is on." }],
  createdAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
  source: "meta",
  ...extra
});

const usage: TemplateUsage = {
  broadcasts: [
    { id: "b1", name: "Diwali", status: "scheduled", statusText: "scheduled" },
    { id: "b2", name: "Restock", status: "draft", statusText: "draft" }
  ],
  drips: [{ id: "d1", name: "Welcome", status: "active" }],
  storeMessages: [],
  total: 3
};

const renderForm = (props: Parameters<typeof TemplateCreateForm>[0]) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TemplateCreateForm {...props} />
    </QueryClientProvider>
  );

// Its name is the tooltip when it's off, so find it by its text.
const saveButton = () =>
  screen.getByText("Save changes").closest("button") as HTMLButtonElement;

// Loading settles for half a second before edits count as changes.
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 600)));

describe("editing an approved template in use", () => {
  it("lists where it's used and asks before saving", async () => {
    api.updateApprovedTemplate.mockResolvedValue({
      message: "Your change was sent to WhatsApp for review.",
      data: { template: approved() }
    });
    renderForm({ initialTemplate: approved(), editKind: "meta", usage });
    expect(screen.getAllByText("Used in").length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("link", { name: "Diwali" })[0].getAttribute("href")
    ).toBe("/broadcasts/b1");

    await settle();
    fireEvent.change(screen.getByLabelText("Message body"), {
      target: { value: "Hello there, our sale ends Sunday." }
    });
    fireEvent.click(saveButton());
    expect(
      await screen.findByText(
        "This template is used by 2 broadcasts and 1 drip. After you save, WhatsApp reviews the change, usually within minutes to a day. Messages using it wait until it's approved again."
      )
    ).toBeTruthy();
    expect(api.updateApprovedTemplate).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Save and send for review" })
    );
    await act(async () => {});
    expect(api.updateApprovedTemplate).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Your change was sent to WhatsApp for review.")
    ).toBeTruthy();
  });

  it("says when the next edit is possible, with Save off", () => {
    renderForm({
      initialTemplate: approved({
        approvedEditTimes: [new Date(Date.now() - 60 * 60 * 1000).toISOString()]
      }),
      editKind: "meta"
    });
    expect(screen.getByText(/Next edit possible after/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
  });

  it("says when WhatsApp moved it to another category", () => {
    renderForm({
      initialTemplate: approved({
        categoryChange: {
          from: "UTILITY",
          to: "MARKETING",
          at: "2026-12-12T09:00:00Z"
        }
      }),
      editKind: "meta"
    });
    expect(screen.getByText(/WhatsApp moved this to/).textContent).toContain(
      "12 Dec"
    );
  });
});

describe("names and translations", () => {
  it("shows a typed name in WhatsApp's format", () => {
    renderForm({});
    fireEvent.change(screen.getByLabelText("Template name"), {
      target: { value: "Diwali Offer!" }
    });
    expect(screen.getByText("diwali_offer")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Template name"), {
      target: { value: "!!" }
    });
    expect(
      screen.getByText("Give the template a name using letters or numbers.")
    ).toBeTruthy();
  });

  it("keeps the name for a translation and asks for its language", async () => {
    renderForm({ translationOf: approved(), usedLanguages: ["en_US"] });
    expect(screen.getByText("Add translation")).toBeTruthy();
    expect(screen.getByText("diwali_offer")).toBeTruthy();
    expect(screen.queryByLabelText("Template name")).toBe(null);
    expect(screen.queryByRole("option", { name: /English \(US\)/ })).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Send for review" }));
    expect(
      (await screen.findAllByText("Choose the language of the translation."))
        .length
    ).toBeGreaterThan(0);
    expect(api.createTemplate).not.toHaveBeenCalled();
  });
});

describe("a media header with no saved file", () => {
  it("asks for the file again before an edit", () => {
    renderForm({
      initialTemplate: approved({
        components: [
          {
            type: "HEADER",
            format: "IMAGE",
            example: { header_handle: ["https://example.com/old.jpg"] }
          },
          { type: "BODY", text: "Hello there, our sale is on." }
        ]
      }),
      editKind: "meta"
    });
    expect(
      screen.getByText(
        "Choose the picture again. WhatsApp needs it with every change."
      )
    ).toBeTruthy();
    expect(screen.getAllByText("Header media selected").length).toBeGreaterThan(
      0
    );
  });

  it("keeps the saved file when there is one", () => {
    renderForm({
      initialTemplate: approved({
        defaultMediaId: "m1",
        components: [
          { type: "HEADER", format: "IMAGE" },
          { type: "BODY", text: "Hello there, our sale is on." }
        ]
      }),
      editKind: "meta"
    });
    expect(screen.queryByText(/WhatsApp needs it with every change/)).toBe(
      null
    );
  });
});

describe("Save on an approved template", () => {
  const cartReminder = approved({
    name: "store_cart_reminder",
    language: "en",
    components: [
      {
        type: "BODY",
        text: "Hi {{1}}, you left {{2}} in your cart at {{3}}. Your total is {{4}}. Tap below to complete your order.",
        example: {
          body_text: [["Asha", "Blue T-shirt ×2", "Your Store", "₹1,499.00"]]
        }
      },
      {
        type: "BUTTONS",
        buttons: [
          {
            type: "URL",
            text: "Complete my order",
            url: "https://shop.example.com/?whatching_cart={{1}}",
            // As the Store saves it: just the {{1}} part, not a full link.
            example: ["a1b2c3d4e5f6"]
          }
        ]
      }
    ]
  });

  it("turns on after a body edit", async () => {
    renderForm({ initialTemplate: cartReminder, editKind: "meta" });
    expect(saveButton().disabled).toBe(true);
    await settle();
    fireEvent.change(screen.getByLabelText("Message body"), {
      target: {
        value:
          "Hi {{1}}, you left {{2}} in your cart at {{3}}. Your total is {{4}}. Tap below to finish your order now."
      }
    });
    expect(saveButton().disabled).toBe(false);
  });

  it("starts with the template's own footer (none), and saves none", async () => {
    api.updateApprovedTemplate.mockResolvedValue({
      data: { template: cartReminder }
    });
    renderForm({ initialTemplate: cartReminder, editKind: "meta" });
    expect((screen.getByLabelText("Footer") as HTMLInputElement).value).toBe(
      ""
    );
    await settle();
    fireEvent.change(screen.getByLabelText("Message body"), {
      target: {
        value:
          "Hi {{1}}, you left {{2}} in your cart at {{3}}. Your total is {{4}}. Tap below to finish your order now."
      }
    });
    fireEvent.click(saveButton());
    await act(async () => {});
    const sent = api.updateApprovedTemplate.mock.calls[0][0].payload
      .components as Array<{ type: string }>;
    expect(sent.map((component) => component.type)).toEqual([
      "BODY",
      "BUTTONS"
    ]);
  });

  it("turns on after a footer edit", async () => {
    renderForm({ initialTemplate: cartReminder, editKind: "meta" });
    await settle();
    fireEvent.change(screen.getByLabelText("Footer"), {
      target: { value: "Thanks for shopping with us" }
    });
    expect(saveButton().disabled).toBe(false);
  });
});
