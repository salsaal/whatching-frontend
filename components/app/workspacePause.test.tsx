import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  renderHook,
  screen
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Broadcast } from "@/client-api/types/broadcasts.type";
import { WorkspacePausedNotice } from "@/components/app/WorkspacePausedNotice";
import { formatDateTime } from "@/lib/displayFormat";
import { isWorkspacePaused, useWorkspacePaused } from "@/lib/workspacePause";
import { Organization, useOrganizationStore } from "@/stores/organizationStore";

const consent = vi.fn();
vi.mock("@/client-api/functions/broadcasts", () => ({
  consentToBroadcastMessagingLimitRetry: (id: string) => consent(id),
  cancelBroadcast: vi.fn(),
  previewBroadcastAudienceCount: vi.fn(),
  startBroadcast: vi.fn()
}));

const { messagingLimitResumeText, useRetryConsent } = await import(
  "@/components/broadcasts/BroadcastActions"
);

const setPaused = (pausedAt: string | null) =>
  act(() =>
    useOrganizationStore.setState({
      activeOrganization: { _id: "org-1", pausedAt } as Organization
    })
  );

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => {
  consent.mockReset();
  consent.mockResolvedValue({
    message: "Retrying.",
    data: { broadcastId: "b1" }
  });
  setPaused(null);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("paused workspace", () => {
  it("is paused only while pausedAt is set", () => {
    expect(isWorkspacePaused(null)).toBe(false);
    expect(isWorkspacePaused({ pausedAt: null })).toBe(false);
    expect(isWorkspacePaused({ pausedAt: "2026-11-27T10:00:00.000Z" })).toBe(
      true
    );
    const { result } = renderHook(() => useWorkspacePaused());
    expect(result.current).toBe(false);
    setPaused("2026-11-27T10:00:00.000Z");
    expect(result.current).toBe(true);
  });

  it("shows the banner text and a way to reach support", () => {
    render(<WorkspacePausedNotice />);
    expect(screen.getByRole("alert").textContent).toContain(
      "Your workspace is paused. Nothing is being sent to your customers. Please contact support."
    );
    expect(
      screen.getByRole("link", { name: "Contact support" }).getAttribute("href")
    ).toBe("/settings/help");
  });

  it("holds Retry while the workspace is paused, and never resumes on its own", async () => {
    setPaused("2026-11-27T10:00:00.000Z");
    const { result } = renderHook(() => useRetryConsent(), { wrapper });
    expect(result.current.isPaused).toBe(true);

    setPaused(null);
    expect(result.current.isPaused).toBe(false);
    // The server approves broadcasts set to retry; the app never does.
    expect(consent).not.toHaveBeenCalled();
    act(() => result.current.consent("b1"));
    await vi.waitFor(() => expect(consent).toHaveBeenCalledWith("b1"));
  });

  it("says when a broadcast paused at Meta's limit resumes", () => {
    const scheduledAt = "2026-12-08T09:30:00.000Z";
    expect(
      messagingLimitResumeText({
        status: "paused_limit",
        messagingLimitRetry: {
          status: "scheduled",
          scheduledAt,
          detectedAt: "2026-12-07T09:30:00.000Z",
          eligibleAt: scheduledAt,
          attempt: 1
        }
      } as Broadcast)
    ).toBe(
      `Paused at Meta's daily limit. Resumes automatically on ${formatDateTime(scheduledAt)}.`
    );
    // Waiting for Retry: no date to give.
    expect(
      messagingLimitResumeText({
        status: "paused_limit",
        messagingLimitRetry: {
          status: "awaiting_consent",
          detectedAt: "2026-12-07T09:30:00.000Z",
          eligibleAt: scheduledAt,
          attempt: 1
        }
      } as Broadcast)
    ).toBe(null);
  });
});
