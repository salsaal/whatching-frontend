import { describe, expect, it } from "vitest";

import {
  commentRuleProblem,
  connectErrorText,
  connectWarningText,
  loginErrorText,
  mediaShortLabel,
  mediaTypeLabel
} from "@/lib/instagram";

const rule = {
  name: "Linen Shirt price",
  scope: "all_media" as const,
  keywords: ["price"],
  sendPublicReply: true,
  sendPrivateReply: true,
  publicReplyText: "Sent you a DM!",
  privateReplyText: "The Linen Shirt is ₹2,499."
};

describe("Instagram plain words", () => {
  it("names posts the way people do", () => {
    expect(mediaTypeLabel({ mediaType: "IMAGE" })).toBe("Photo");
    expect(mediaTypeLabel({ mediaType: "CAROUSEL_ALBUM" })).toBe("Carousel");
    expect(mediaTypeLabel({ mediaType: "VIDEO" })).toBe("Video");
    expect(
      mediaTypeLabel({ mediaType: "VIDEO", mediaProductType: "REELS" })
    ).toBe("Reel");
    expect(mediaTypeLabel({})).toBe("Post");
    expect(mediaShortLabel({ caption: " Summer dress " })).toBe("Summer dress");
    expect(mediaShortLabel(undefined)).toBe("A post");
  });

  it("shows the server's plain connect errors, never Meta's", () => {
    expect(
      connectErrorText({
        response: {
          status: 409,
          data: {
            message:
              "This Instagram business account is already connected to another workspace."
          }
        }
      })
    ).toBe(
      "This Instagram business account is already connected to another workspace."
    );
    expect(
      connectErrorText({
        response: {
          status: 400,
          data: { message: "Error validating verification code (#100)" }
        }
      })
    ).toBe("Instagram didn't accept the sign-in. Please try connecting again.");
    expect(connectErrorText(new Error("Network Error"))).toBe(
      "Instagram didn't accept the sign-in. Please try connecting again."
    );
    expect(connectWarningText("instagram_login_profile_lookup_failed")).toMatch(
      /^Connected\. Instagram didn't send your profile details yet/
    );
    expect(connectWarningText("something_new")).toMatch(/^Connected, but/);
    expect(loginErrorText("access_denied")).toBe(
      "Instagram sign-in was cancelled."
    );
  });

  it("won't save a reply that's switched on with nothing to send", () => {
    expect(commentRuleProblem(rule)).toBe("");
    expect(commentRuleProblem({ ...rule, publicReplyText: "  " })).toBe(
      "Write the reply that goes under the comment, or switch it off."
    );
    expect(commentRuleProblem({ ...rule, privateReplyText: "" })).toBe(
      "Write the DM, or switch it off."
    );
    // A switched-off reply needs no text.
    expect(
      commentRuleProblem({
        ...rule,
        sendPublicReply: false,
        publicReplyText: ""
      })
    ).toBe("");
    expect(
      commentRuleProblem({
        ...rule,
        sendPublicReply: false,
        sendPrivateReply: false
      })
    ).toBe("Turn on the public reply, the DM, or both.");
    expect(
      commentRuleProblem({ ...rule, scope: "specific_media", mediaIds: [] })
    ).toBe("Choose at least one post.");
  });
});
