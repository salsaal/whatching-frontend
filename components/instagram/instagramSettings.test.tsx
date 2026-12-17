import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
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
          onOpenMessageFlow={vi.fn()}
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
  it("has menu keywords but no opt-out list", async () => {
    show();
    expect(await screen.findByText("Menu keywords")).toBeTruthy();
    expect(screen.queryByText(/Opt-out keywords/)).toBeNull();
    expect(screen.queryByText("BAND KARO")).toBeNull();
    // The same switch box as DMs, without the flow picker.
    expect(screen.getByText("Instagram DMs")).toBeTruthy();
    expect(screen.getByText("On. Your flow answers new DMs.")).toBeTruthy();
    expect(screen.queryByText("Answering now")).toBeNull();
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
    expect(
      await screen.findByText(/STOP is also an opt-out word/)
    ).toBeTruthy();
  });
});
