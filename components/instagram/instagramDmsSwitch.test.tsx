import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Organization } from "@/stores/organizationStore";

const getSettings = vi.fn();
const updateSettings = vi.fn();
const getCanvases = vi.fn();
const setStatus = vi.fn();
vi.mock("@/client-api/functions/instagram", () => ({
  getInstagramAutomationSettings: () => getSettings(),
  updateInstagramAutomationSettings: (patch: unknown) => updateSettings(patch),
  getInstagramCanvases: () => getCanvases(),
  updateInstagramCanvasStatus: (args: unknown) => setStatus(args)
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { InstagramDmsSwitchCard } = await import(
  "@/components/instagram/InstagramDmsSwitchCard"
);
const { useOrganizationStore } = await import("@/stores/organizationStore");

const show = (showFlowPicker = true) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      <InstagramDmsSwitchCard
        username="linenandco"
        showFlowPicker={showFlowPicker}
      />
    </QueryClientProvider>
  );
};

afterEach(cleanup);
beforeEach(() => {
  [getSettings, updateSettings, getCanvases, setStatus].forEach((mock) =>
    mock.mockReset()
  );
  useOrganizationStore.setState({
    activeOrganization: { _id: "org-1" } as Organization
  });
  getSettings.mockResolvedValue({
    data: { settings: { isAutomationEnabled: true } }
  });
  getCanvases.mockResolvedValue({
    data: {
      canvases: [
        {
          _id: "f1",
          name: "Shop assistant",
          status: "active",
          hasLiveVersion: true
        },
        {
          _id: "f2",
          name: "Sale week",
          status: "inactive",
          hasLiveVersion: true
        },
        { _id: "f3", name: "Draft", status: "inactive", hasLiveVersion: false }
      ]
    }
  });
  updateSettings.mockResolvedValue({ data: { settings: {} } });
  setStatus.mockResolvedValue({ data: {} });
});

describe("Instagram DMs switch box", () => {
  it("names the flow answering now", async () => {
    show();
    expect(
      await screen.findByText("On. Your flow answers new DMs.")
    ).toBeTruthy();
    expect(await screen.findByText("Answering now")).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Flow answering DMs" }).textContent
    ).toContain("Shop assistant");
  });

  it("asks before turning the DMs off", async () => {
    show(false);
    fireEvent.click(
      await screen.findByRole("switch", { name: "Instagram DMs" })
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Stop answering @linenandco?")
    ).toBeTruthy();
    expect(updateSettings).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn off" }));
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({
        isAutomationEnabled: false
      })
    );
    expect(screen.queryByText("Answering now")).toBeNull();
  });

  it("turns the DMs on without asking", async () => {
    getSettings.mockResolvedValue({
      data: { settings: { isAutomationEnabled: false } }
    });
    show();
    expect(
      await screen.findByText("Off. Every DM goes to your team.")
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Instagram DMs" }));
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({ isAutomationEnabled: true })
    );
  });
});
