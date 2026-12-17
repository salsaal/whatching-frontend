import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import type { Organization } from "@/stores/organizationStore";

const getSettings = vi.fn();
const updateSettings = vi.fn();
vi.mock("@/client-api/functions/instagram", () => ({
  getInstagramAutomationSettings: () => getSettings(),
  updateInstagramAutomationSettings: (patch: unknown) => updateSettings(patch),
  getInstagramCanvases: () => Promise.resolve({ data: { canvases: [] } }),
  updateInstagramCanvasStatus: vi.fn()
}));

const { InstagramSettingsTab } = await import(
  "@/components/instagram/InstagramSettingsTab"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const show = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <InstagramSettingsTab
          canvases={[]}
          username="linenandco"
          onDisconnect={vi.fn()}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
};

afterEach(cleanup);
beforeEach(() => {
  getSettings.mockReset();
  updateSettings.mockReset();
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1" } as Organization
  });
  getSettings.mockResolvedValue({
    data: {
      settings: {
        isAutomationEnabled: true,
        isAiEnabled: false,
        greetingKeywords: ["hi", "menu"],
        optOutKeywords: ["band karo"],
        spamProtectionEnabled: false,
        spamFloodThreshold: 8,
        spamFloodWindowSeconds: 60
      }
    }
  });
});

describe("Instagram settings", () => {
  it("has short rows like the bot's, and no opt-out list", async () => {
    show();
    expect(await screen.findByText("Words that open the menu")).toBeTruthy();
    expect(screen.getByText("HI, MENU")).toBeTruthy();
    expect(screen.queryByText(/Opt-out keywords/)).toBeNull();
    expect(screen.queryByText("BAND KARO")).toBeNull();
    expect(screen.getByText("STOP and START already work.")).toBeTruthy();
    expect(screen.getByText("Disconnect Instagram")).toBeTruthy();
    // The same switch box as DMs, without the flow picker.
    expect(screen.getByText("Instagram DMs")).toBeTruthy();
    expect(screen.getByText("On. Your flow answers new DMs.")).toBeTruthy();
    expect(screen.queryByText("Answering now")).toBeNull();
    // AI is off here, so it says so plainly.
    expect(
      screen.getByText("Off. People only get your flow's replies.")
    ).toBeTruthy();
  });

  it("says the AI needs a flow switched on", async () => {
    getSettings.mockResolvedValue({
      data: {
        settings: {
          isAutomationEnabled: true,
          isAiEnabled: true,
          greetingKeywords: [],
          spamProtectionEnabled: false,
          spamFloodThreshold: 8,
          spamFloodWindowSeconds: 60
        }
      }
    });
    show();
    expect(
      await screen.findByText("On, but no flow is switched on.")
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Go to DMs" }).getAttribute("href")
    ).toBe("/instagram/dms");
    expect(screen.getByText("None. No word opens the menu.")).toBeTruthy();
  });

  it("still warns that STOP can't open the menu", async () => {
    getSettings.mockResolvedValue({
      data: {
        settings: {
          isAutomationEnabled: true,
          isAiEnabled: false,
          greetingKeywords: ["HI", "STOP"],
          spamProtectionEnabled: false,
          spamFloodThreshold: 8,
          spamFloodWindowSeconds: 60
        }
      }
    });
    show();
    await screen.findByText("HI, STOP");
    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
    expect(
      await screen.findByText(
        "STOP is also a stop word, so it won't open the menu."
      )
    ).toBeTruthy();
  });
});
