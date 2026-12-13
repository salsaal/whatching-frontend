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
  isUnnamedFlow,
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

const starter: BotCanvasStarter = {
  id: "starter",
  name: "Starter template",
  description: "A main menu with the usual choices.",
  state: {
    defaultTriggerKey: "DEFAULT",
    nodes: [
      {
        id: "node_default",
        triggerKey: "DEFAULT",
        name: "Main menu",
        blockType: "buttons",
        content: {
          bodyText: "Hi, how can we help?",
          buttons: [
            { id: "FAQ", replyId: "FAQ", title: "FAQ" },
            { id: "DETAILS", replyId: "DETAILS", title: "Leave your details" },
            { id: "TEAM", replyId: "TEAM", title: "Talk to the team" }
          ]
        },
        actions: [
          {
            actionId: "a1",
            type: "go_to_trigger",
            replyId: "FAQ",
            label: "FAQ"
          },
          {
            actionId: "a2",
            type: "go_to_trigger",
            replyId: "DETAILS",
            label: "Leave your details"
          },
          {
            actionId: "a3",
            type: "go_to_trigger",
            replyId: "TEAM",
            label: "Talk to the team"
          }
        ]
      }
    ],
    edges: []
  }
};

const blank: BotCanvasStarter = {
  id: "blank",
  name: "Blank",
  description: "Start from one empty message.",
  state: { nodes: [], edges: [] }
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
    expect(screen.getByText("Leave your details")).toBeTruthy();
    expect(screen.getByText("Talk to the team")).toBeTruthy();
  });

  it("creates the flow from the choice and opens it", async () => {
    api.listBotCanvasStarters.mockResolvedValue([starter, blank]);
    api.createBotCanvasFromStarter.mockResolvedValue("canvas_1");
    const onCreated = renderDialog();
    fireEvent.click(await screen.findByRole("button", { name: /Blank/ }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("canvas_1"));
    expect(api.createBotCanvasFromStarter.mock.calls[0][0]).toEqual({
      starter: blank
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
      options: ["FAQ", "Leave your details", "Talk to the team"]
    });
    expect(starterOutline(blank)).toBeNull();
  });
});
