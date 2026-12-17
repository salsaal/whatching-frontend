import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({
  pathname: "/auth/login",
  query: {} as Record<string, string>,
  isReady: true,
  push: vi.fn(),
  replace: vi.fn()
}));
vi.mock("next/router", () => ({ useRouter: () => router }));

const auth = vi.hoisted(() => ({
  loginUser: vi.fn(),
  resendVerification: vi.fn(),
  verifyEmail: vi.fn(),
  resetPassword: vi.fn()
}));
vi.mock("@/client-api/functions/auth", () => auth);

const { default: LoginPage } = await import("@/pages/auth/login");
const { default: VerifyPage } = await import("@/pages/auth/verify");
const { default: ResetPage } = await import("@/pages/auth/reset-password");

const renderPage = (page: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>
  );

const SHOPIFY_NEXT = "/overview?connectMeta=1&workspace=w1&from=shopify";

beforeEach(() => {
  router.query = {};
  router.push.mockReset();
  Object.values(auth).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

describe("Sign-in from the Shopify app", () => {
  it("offers a website sign-up normally", () => {
    renderPage(<LoginPage />);
    expect(
      screen.getByRole("link", { name: "Create an account" })
    ).toBeTruthy();
  });

  it("offers no sign-up when it came from Shopify, and keeps it on Forgot", () => {
    router.query = { next: SHOPIFY_NEXT };
    renderPage(<LoginPage />);
    expect(screen.queryByRole("link", { name: "Create an account" })).toBe(
      null
    );
    expect(screen.queryByText(/New here/)).toBe(null);
    const forgot = screen
      .getByRole("link", { name: "Forgot?" })
      .getAttribute("href");
    expect(forgot).toContain("/auth/forgot-password?");
    expect(forgot).toContain("from=shopify");
  });

  it("goes back to the Shopify link after signing in", async () => {
    router.query = { next: SHOPIFY_NEXT };
    auth.loginUser.mockResolvedValue({
      token: "t",
      data: { user: { _id: "u1" } }
    });
    renderPage(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "emma@example.com" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(SHOPIFY_NEXT));
  });
});

describe("Confirm-email page", () => {
  it("says Back to login, not Back to signup, when the link fails", async () => {
    router.query = { token: "bad" };
    auth.verifyEmail.mockRejectedValue(new Error("nope"));
    renderPage(<VerifyPage />);
    expect(await screen.findByText("Verification failed")).toBeTruthy();
    expect(screen.queryByText("Back to signup")).toBe(null);
    fireEvent.click(screen.getByRole("button", { name: "Back to login" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/auth/login",
      query: {}
    });
  });

  it("keeps from=shopify on the way back to sign in", async () => {
    router.query = { email: "emma@example.com", from: "shopify" };
    auth.resendVerification.mockResolvedValue({ message: "Sent" });
    renderPage(<VerifyPage />);
    expect(await screen.findByText("Check your email")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Resend verification link" })
    );
    await waitFor(() =>
      expect(auth.resendVerification).toHaveBeenCalledWith({
        email: "emma@example.com",
        from: "shopify"
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Back to login" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/auth/login",
      query: { from: "shopify" }
    });
  });

  it("goes on to the WhatsApp step after a confirmation from Shopify", async () => {
    router.query = { token: "good", from: "shopify" };
    auth.verifyEmail.mockResolvedValue({
      token: "t",
      data: { user: { _id: "u1" } }
    });
    renderPage(<VerifyPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Continue/ }));
    expect(router.push).toHaveBeenCalledWith(
      `/workspaces?from=login&next=${encodeURIComponent("/overview?connectMeta=1")}`
    );
  });

  it("goes to Overview as before for a website sign-up", async () => {
    router.query = { token: "good" };
    auth.verifyEmail.mockResolvedValue({
      token: "t",
      data: { user: { _id: "u1" } }
    });
    renderPage(<VerifyPage />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Go to Overview/ })
    );
    expect(router.push).toHaveBeenCalledWith("/workspaces?from=login");
  });
});

describe("Reset-password page", () => {
  it("keeps from=shopify on its way back to sign in", () => {
    router.query = { token: "t", from: "shopify" };
    renderPage(<ResetPage />);
    expect(
      screen.getByRole("link", { name: "Back to log in" }).getAttribute("href")
    ).toBe("/auth/login?from=shopify");
  });

  it("links plain sign-in for a website reset", () => {
    router.query = { token: "t" };
    renderPage(<ResetPage />);
    expect(
      screen.getByRole("link", { name: "Back to log in" }).getAttribute("href")
    ).toBe("/auth/login");
  });
});
