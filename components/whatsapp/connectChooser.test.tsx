import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConnectNumberChooser } from "@/components/whatsapp/ConnectNumberChooser";
import { signupFeatureExtras } from "@/lib/embeddedSignup";

afterEach(cleanup);

describe("choosing which number to connect", () => {
  it("offers the app number or a new one, and says what changes", () => {
    const onChoose = vi.fn();
    render(
      <ConnectNumberChooser open onOpenChange={vi.fn()} onChoose={onChoose} />
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: /Use the number on my WhatsApp Business app/
      })
    );
    expect(onChoose).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: /Use a new number/ }));
    expect(onChoose).toHaveBeenLastCalledWith(false);

    fireEvent.click(
      screen.getByRole("button", { name: "What changes on your phone" })
    );
    expect(
      screen.getByText(/Earlier chats stay on your phone. They/)
    ).toBeTruthy();
    expect(screen.getByText(/about 14 days/)).toBeTruthy();
  });

  it("asks Meta for the right window in v4 and v5", () => {
    expect(signupFeatureExtras("v4", true)).toEqual({
      featureType: "whatsapp_business_app_onboarding",
      feature_type: "whatsapp_business_app_onboarding"
    });
    expect(signupFeatureExtras("v4", false)).toEqual({});
    expect(signupFeatureExtras("v5", true)).toEqual({});
    expect(signupFeatureExtras("v5", false)).toEqual({
      features: [{ name: "whatsapp_business_app_onboarding", enabled: false }]
    });
  });
});
