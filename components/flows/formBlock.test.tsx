import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { ReactFlowProvider, type Node } from "@xyflow/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WhatsAppForm } from "@/client-api/types/forms.type";

// The bot builder's "Send form" block (Forms part 2).

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const api = vi.hoisted(() => ({ listForms: vi.fn() }));
vi.mock("@/client-api/functions/forms", () => api);
vi.mock("@/components/billing/PlansLink", () => ({
  PlansLink: ({ children }: { children: ReactNode }) => (
    <a href="https://whatching.test/plans">{children}</a>
  )
}));

const {
  cloneBlockOptions,
  defaultContent,
  FORM_SUBMITTED_REPLY_ID,
  getContentActions
} = await import("@/lib/flowBuilder");
const { getDeadEnds } = await import("@/components/flows/flowGraph");
const { default: BotFlowNode } = await import("@/components/flows/BotFlowNode");
const { FormBlockFields, contentForForm } = await import(
  "@/components/flows/FormBlockFields"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const form = (extra: Partial<WhatsAppForm>) =>
  ({
    id: "f1",
    name: "Get a callback",
    status: "published",
    messageText: "Want us to call you? Fill in this short form.",
    buttonText: "Fill in",
    notReadyOn: [],
    readyEverywhere: true,
    ...extra
  }) as WhatsAppForm;

beforeEach(() => {
  api.listForms.mockReset();
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1", name: "Linen House" }
  } as never);
});
afterEach(() => cleanup());

describe("its one next step", () => {
  it("is After they send it, the same on every Send form block", () => {
    const content = defaultContent("form");
    expect(content).toEqual({
      formId: "",
      formName: "",
      bodyText: "",
      buttonText: ""
    });
    expect(getContentActions("form", content)).toEqual([
      {
        actionId: "option_form_submitted",
        type: "go_to_trigger",
        replyId: FORM_SUBMITTED_REPLY_ID,
        label: "After they send it"
      }
    ]);
  });

  it("keeps its reply ID when the block is copied", () => {
    const copied = cloneBlockOptions(
      "form",
      { formId: "f1", formName: "Get a callback" },
      getContentActions("form", {})
    );
    expect(copied.actions[0].replyId).toBe("form_submitted");
    expect(copied.actions[0].nextTriggerKey).toBeUndefined();
    expect(copied.content.formId).toBe("f1");
  });

  it("isn't counted as leading nowhere when left unconnected", () => {
    const formNode: Node = {
      id: "n1",
      position: { x: 0, y: 0 },
      data: {
        blockType: "form",
        triggerKey: "CALLBACK",
        actions: getContentActions("form", {})
      }
    };
    const buttonsNode: Node = {
      id: "n2",
      position: { x: 0, y: 0 },
      data: {
        blockType: "buttons",
        triggerKey: "MENU",
        actions: [
          { actionId: "a1", type: "go_to_trigger", replyId: "r1", label: "Hi" }
        ]
      }
    };
    expect(
      getDeadEnds([formNode, buttonsNode], [], "WhatsApp").map(
        (entry) => entry.nodeId
      )
    ).toEqual(["n2"]);
  });
});

describe("the block on the canvas", () => {
  const show = (data: Record<string, unknown>) => {
    // Only what the card reads; React Flow passes the rest.
    const props = {
      id: "n1",
      selected: false,
      data: {
        label: "Callback form",
        triggerKey: "CALLBACK",
        blockType: "form",
        actions: getContentActions("form", {}),
        ...data
      }
    } as unknown as React.ComponentProps<typeof BotFlowNode>;
    return render(
      <ReactFlowProvider>
        <BotFlowNode {...props} />
      </ReactFlowProvider>
    );
  };

  it("unconnected: says the form's thank-you is sent, not Choose next step", () => {
    show({
      content: { formId: "f1", formName: "Get a callback" },
      summary: "Want us to call you?"
    });
    expect(screen.getByText("Send form")).toBeTruthy();
    expect(screen.getByText("Form · Get a callback")).toBeTruthy();
    expect(screen.getByText("After they send it")).toBeTruthy();
    expect(screen.getByText("Sends the thank-you")).toBeTruthy();
    expect(screen.queryByText("Choose next step")).toBe(null);
  });

  it("connected: shows where it goes", () => {
    show({
      content: { formId: "f1", formName: "Get a callback" },
      targets: { option_form_submitted: "Thanks" }
    });
    expect(screen.getByText("→ Thanks")).toBeTruthy();
    expect(screen.queryByText("Sends the thank-you")).toBe(null);
  });

  it("with no form yet, asks for one", () => {
    show({ content: defaultContent("form") });
    expect(screen.getByText("Choose the form to send.")).toBeTruthy();
  });
});

describe("picking the form", () => {
  const withQueries = (ui: ReactNode) =>
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        {ui}
      </QueryClientProvider>
    );

  it("starts the message and button as the new form's, unless changed", () => {
    const callback = form({});
    const booking = form({
      id: "f2",
      name: "Book an appointment",
      messageText: "Book your appointment here.",
      buttonText: "Book now"
    });
    // Still the old form's words: they follow the new form.
    expect(
      contentForForm(
        { bodyText: callback.messageText, buttonText: "Fill in" },
        booking,
        callback
      )
    ).toEqual({
      formId: "f2",
      formName: "Book an appointment",
      bodyText: "Book your appointment here.",
      buttonText: "Book now"
    });
    // Their own words stay.
    expect(
      contentForForm(
        { bodyText: "Pick a slot below", buttonText: "Fill in" },
        booking,
        callback
      )
    ).toMatchObject({ bodyText: "Pick a slot below", buttonText: "Book now" });
  });

  it("lists only published forms and links to the Forms page", async () => {
    api.listForms.mockResolvedValue({
      data: {
        enabledForPlan: true,
        forms: [
          form({}),
          form({ id: "f2", name: "Survey", status: "retired" }),
          form({ id: "f3", name: "Draft one", status: "draft" })
        ]
      }
    });
    const onChange = vi.fn();
    withQueries(
      <FormBlockFields
        content={defaultContent("form")}
        readOnly={false}
        onChange={onChange}
      />
    );
    expect(
      await screen.findByText("Only published forms show here.", {
        exact: false
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Create a form" }).getAttribute("href")
    ).toBe("/forms");
    expect(screen.getByText("0/20 characters")).toBeTruthy();
  });

  it("says why a retired form can't be sent", async () => {
    api.listForms.mockResolvedValue({
      data: {
        enabledForPlan: true,
        forms: [form({}), form({ id: "f2", name: "Survey", status: "retired" })]
      }
    });
    withQueries(
      <FormBlockFields
        content={{
          formId: "f2",
          formName: "Survey",
          bodyText: "Hi",
          buttonText: "Go"
        }}
        readOnly={false}
        onChange={vi.fn()}
      />
    );
    expect(
      await screen.findByText("The form “Survey” is retired. Choose another.")
    ).toBeTruthy();
  });

  it("on Basic, says Forms are on Pro", async () => {
    api.listForms.mockResolvedValue({
      data: { enabledForPlan: false, forms: [] }
    });
    withQueries(
      <FormBlockFields
        content={defaultContent("form")}
        readOnly={false}
        onChange={vi.fn()}
      />
    );
    expect(await screen.findByText("Forms are on the Pro plan.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Upgrade to Pro" })).toBeTruthy();
  });

  it("changing the message updates only this block", async () => {
    api.listForms.mockResolvedValue({
      data: { enabledForPlan: true, forms: [form({})] }
    });
    const onChange = vi.fn();
    withQueries(
      <FormBlockFields
        content={{
          formId: "f1",
          formName: "Get a callback",
          bodyText: "Want us to call you?",
          buttonText: "Fill in"
        }}
        readOnly={false}
        onChange={onChange}
      />
    );
    await waitFor(() => expect(api.listForms).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Leave your number" }
    });
    expect(onChange).toHaveBeenCalledWith({ bodyText: "Leave your number" });
  });
});
