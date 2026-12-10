import { cleanup, render, screen } from "@testing-library/react";
import { ReactFlowProvider, type Node } from "@xyflow/react";
import { afterEach, describe, expect, it } from "vitest";

import BotFlowNode from "@/components/flows/BotFlowNode";
import { getDeadEnds } from "@/components/flows/flowGraph";
import {
  cloneBlockOptions,
  defaultContent,
  getContentActions
} from "@/lib/flowBuilder";

// Ask for location / Ask for address: "After they share" (W9).

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(() => cleanup());

const cases = [
  ["location_request", "location_shared"],
  ["address_request", "address_shared"]
] as const;

describe.each(cases)("%s", (blockType, replyId) => {
  it("has one next step, After they share", () => {
    expect(getContentActions(blockType, defaultContent(blockType))).toEqual([
      {
        actionId: `option_${replyId}`,
        type: "go_to_trigger",
        replyId,
        label: "After they share"
      }
    ]);
  });

  it("keeps its reply ID when copied, with nothing connected", () => {
    const copied = cloneBlockOptions(
      blockType,
      defaultContent(blockType),
      getContentActions(blockType, {})
    );
    expect(copied.actions).toHaveLength(1);
    expect(copied.actions[0].replyId).toBe(replyId);
    expect(copied.actions[0].nextTriggerKey).toBeUndefined();
  });

  it("isn't counted as leading nowhere when unconnected", () => {
    const node: Node = {
      id: "n1",
      position: { x: 0, y: 0 },
      data: {
        blockType,
        triggerKey: "ASK",
        actions: getContentActions(blockType, {})
      }
    };
    expect(getDeadEnds([node], [], "WhatsApp")).toEqual([]);
  });

  it("on the canvas: says thanks when unconnected, else shows where it goes", () => {
    const show = (targets?: Record<string, string>) => {
      const props = {
        id: "n1",
        selected: false,
        data: {
          label: "Ask",
          triggerKey: "ASK",
          blockType,
          content: defaultContent(blockType),
          actions: getContentActions(blockType, {}),
          targets
        }
      } as unknown as React.ComponentProps<typeof BotFlowNode>;
      return render(
        <ReactFlowProvider>
          <BotFlowNode {...props} />
        </ReactFlowProvider>
      );
    };
    show();
    expect(screen.getByText("After they share")).toBeTruthy();
    expect(screen.getByText("Says thanks")).toBeTruthy();
    expect(screen.queryByText("Choose next step")).toBe(null);
    cleanup();
    show({ [`option_${replyId}`]: "Delivery slots" });
    expect(screen.getByText("→ Delivery slots")).toBeTruthy();
    expect(screen.queryByText("Says thanks")).toBe(null);
  });
});
