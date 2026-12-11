import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/router", () => ({ useRouter: () => ({ push }) }));

const { TrialEndedNotice, TRIAL_ENDED_FALLBACK } = await import(
  "@/components/billing/TrialEndedNotice"
);

afterEach(cleanup);

describe("the trial-ended notice after connecting a number", () => {
  it("shows the server's words and opens Billing on Choose a plan", () => {
    const onClose = vi.fn();
    render(<TrialEndedNotice message="From the server." onClose={onClose} />);
    expect(screen.getByText("From the server.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Choose a plan" }));
    expect(push).toHaveBeenCalledWith("/settings/billing");
    expect(onClose).toHaveBeenCalled();
  });

  it("has its own words when the server sends none, and is closed on null", () => {
    const { rerender } = render(
      <TrialEndedNotice message="" onClose={() => undefined} />
    );
    expect(screen.getByText(TRIAL_ENDED_FALLBACK)).toBeTruthy();
    rerender(<TrialEndedNotice message={null} onClose={() => undefined} />);
    expect(screen.queryByText(TRIAL_ENDED_FALLBACK)).toBe(null);
  });
});
