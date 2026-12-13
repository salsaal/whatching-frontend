import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BotCanvasStarter } from "@/client-api/types/bot.type";
import { NewFlowDialog } from "@/components/flows/NewFlowDialog";
import {
  AI_ENTRY_NOTE,
  defaultContent,
  describeEntryPoint,
  flowDisplayName,
  getContentActions,
  isOptionalNextStep,
  THEN_BLOCK_TYPES,
  THEN_ID,
  isUnnamedFlow,
  newFlowName,
  starterOutline
} from "@/lib/flowBuilder";

const api = vi.hoisted(() => ({
  listBotCanvasStarters: vi.fn(),
  createBotCanvasFromStarter: vi.fn()
}));

vi.mock("@/client-api/functions/bot", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/client-api/functions/bot")>()),
  ...api
}));

// The server's shapes (canvas form: { id, position, data: { … } }).
const block = (
  id: string,
  triggerKey: string,
  name: string,
  blockType: string,
  content: Record<string, unknown>,
  actions: Array<Record<string, unknown>> = []
) => ({
  id,
  type: "botBlock",
  position: { x: 0, y: 0 },
  data: { triggerKey, name, blockType, content, actions }
});

const menuRows = [
  ["MENU_FAQ", "Common questions"],
  ["MENU_DETAILS", "Leave your details"],
  ["MENU_BOOK", "Book a time"],
  ["MENU_TEAM", "Talk to the team"]
];

const starter: BotCanvasStarter = {
  id: "starter",
  name: "Starter template",
  description: "A ready menu. Fill in your answers and publish.",
  state: {
    defaultTriggerKey: "DEFAULT",
    nodes: [
      block(
        "node_default",
        "DEFAULT",
        "Main menu",
        "list",
        {
          bodyText: "Hi, thanks for messaging us!",
          buttonText: "See options",
          sections: [
            {
              title: "",
              rows: menuRows.map(([id, title]) => ({ id, replyId: id, title }))
            }
          ]
        },
        menuRows.map(([id, title]) => ({
          actionId: id.toLowerCase(),
          type: "go_to_trigger",
          replyId: id,
          label: title
        }))
      )
    ],
    edges: []
  }
};

const blank: BotCanvasStarter = {
  id: "blank",
  name: "Blank",
  description: "Start with a welcome message and build your own.",
  state: {
    defaultTriggerKey: "DEFAULT",
    nodes: [
      block("node_default", "DEFAULT", "Main Menu", "text", {
        text: "Hi, thanks for messaging us. How can we help you today?"
      })
    ],
    edges: []
  }
};

const renderDialog = (onCreated = vi.fn()) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  render(
    <QueryClientProvider client={client}>
      <NewFlowDialog open onOpenChange={vi.fn()} onCreated={onCreated} />
    </QueryClientProvider>
  );
  return onCreated;
};

beforeEach(() => {
  api.listBotCanvasStarters.mockReset();
  api.createBotCanvasFromStarter.mockReset();
});
afterEach(() => cleanup());

describe("New flow picker", () => {
  it("offers Starter template first, then Blank, with what the starter holds", async () => {
    api.listBotCanvasStarters.mockResolvedValue([blank, starter]);
    renderDialog();
    const choices = await screen.findAllByRole("button", {
      name: /Starter template|Blank/
    });
    expect(choices.map((button) => button.textContent)).toEqual([
      expect.stringContaining("Starter template"),
      expect.stringContaining("Blank")
    ]);
    expect(screen.getByText("Main menu")).toBeTruthy();
    expect(screen.getByText("Common questions")).toBeTruthy();
    expect(screen.getByText("Book a time")).toBeTruthy();
    expect(screen.getByText("Talk to the team")).toBeTruthy();
    // Blank shows no outline.
    expect(screen.queryByText("Main Menu")).toBeNull();
  });

  it("creates the flow from the choice and opens it", async () => {
    api.listBotCanvasStarters.mockResolvedValue([starter, blank]);
    api.createBotCanvasFromStarter.mockResolvedValue("canvas_1");
    const onCreated = renderDialog();
    fireEvent.click(await screen.findByRole("button", { name: /Blank/ }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("canvas_1"));
    expect(api.createBotCanvasFromStarter.mock.calls[0][0]).toEqual({
      starter: blank,
      name: "New flow"
    });
  });

  it("shows a load error with Try again", async () => {
    api.listBotCanvasStarters.mockRejectedValueOnce(new Error("down"));
    renderDialog();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(api.listBotCanvasStarters).toHaveBeenCalledTimes(2)
    );
  });

  it("says so when the flow can't be created", async () => {
    api.listBotCanvasStarters.mockResolvedValue([starter, blank]);
    api.createBotCanvasFromStarter.mockRejectedValue(new Error("nope"));
    renderDialog();
    fireEvent.click(
      await screen.findByRole("button", { name: /Starter template/ })
    );
    expect(
      await screen.findByText("The flow wasn't created. Please try again.")
    ).toBeTruthy();
  });
});

describe("flow names and notes", () => {
  it("shows old server names the same everywhere", () => {
    expect(flowDisplayName("Primary Bot Canvas")).toBe("Main flow");
    expect(flowDisplayName("Untitled Bot Canvas")).toBe("Untitled flow");
    expect(flowDisplayName("")).toBe("Untitled flow");
    expect(flowDisplayName("Main flow")).toBe("Main flow");
    expect(flowDisplayName(" Sales ")).toBe("Sales");
    expect(isUnnamedFlow("Untitled flow")).toBe(true);
    expect(isUnnamedFlow("Main flow")).toBe(false);
  });

  it("starts a new message empty, and words the AI's way in as a note", () => {
    expect(defaultContent("text")).toEqual({ text: "" });
    expect(describeEntryPoint({ kind: "ai" } as never)).toBe(AI_ENTRY_NOTE);
    expect(AI_ENTRY_NOTE).toBe("The AI can also send people here");
  });

  it("outlines a starter from its first block", () => {
    expect(starterOutline(starter)).toEqual({
      first: "Main menu",
      options: menuRows.map(([, title]) => title)
    });
    expect(starterOutline(blank)).toEqual({ first: "Main Menu", options: [] });
    expect(starterOutline({ state: { nodes: [] } })).toBeNull();
  });
});

describe("Then on a message block", () => {
  it("is one optional next step with the server's id", () => {
    for (const type of THEN_BLOCK_TYPES) {
      expect(getContentActions(type, defaultContent(type))).toEqual([
        {
          actionId: THEN_ID,
          type: "go_to_trigger",
          replyId: THEN_ID,
          label: "Then"
        }
      ]);
      expect(isOptionalNextStep(type, { replyId: THEN_ID })).toBe(true);
    }
  });

  it("isn't offered after blocks that ask something", () => {
    expect(THEN_BLOCK_TYPES).not.toContain("buttons");
    expect(THEN_BLOCK_TYPES).not.toContain("list");
    expect(THEN_BLOCK_TYPES).not.toContain("form");
    expect(
      getContentActions("buttons", defaultContent("buttons")).some(
        (action) => action.actionId === THEN_ID
      )
    ).toBe(false);
  });
});

describe("a new flow's name", () => {
  it("is the choice's name, numbered when taken", () => {
    expect(newFlowName("starter", ["Main flow"])).toBe("Starter template");
    expect(newFlowName("blank", [])).toBe("New flow");
    expect(
      newFlowName("starter", ["Starter template", "starter template 2"])
    ).toBe("Starter template 3");
    expect(newFlowName("blank", ["New flow"])).toBe("New flow 2");
  });
});
