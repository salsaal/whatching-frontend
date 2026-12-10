import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("../axiosInstance", () => ({ default: { post } }));

const { sendConversationReply } = await import("./chat");

beforeEach(() => {
  post.mockReset();
  post.mockResolvedValue({ data: { status: "success" } });
});

describe("a chat reply", () => {
  it("says Send anyway with confirmRepeat, as the form sends it", async () => {
    await sendConversationReply({
      conversationId: "c1",
      payload: { text: "Hello", confirmRepeat: true }
    });
    const body = post.mock.calls[0][1] as FormData;
    expect(body.get("text")).toBe("Hello");
    expect(body.get("confirmRepeat")).toBe("true");
  });

  it("leaves it out otherwise", async () => {
    await sendConversationReply({
      conversationId: "c1",
      payload: { text: "Hi" }
    });
    const body = post.mock.calls[0][1] as FormData;
    expect(body.has("confirmRepeat")).toBe(false);
  });
});
