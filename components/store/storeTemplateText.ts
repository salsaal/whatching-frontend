import type { StoreTemplateResult } from "@/client-api/types/stores.type";

// Languages WhatsApp templates are commonly written in. The text below is
// what gets sent, so it should be written in the language picked here.
export const STORE_TEMPLATE_LANGUAGES = [
  "en",
  "en_US",
  "en_GB",
  "hi",
  "bn",
  "gu",
  "kn",
  "ml",
  "mr",
  "pa",
  "ta",
  "te",
  "ur",
  "ar",
  "es",
  "pt_BR",
  "id"
];

export const outcomeText = (result: StoreTemplateResult) => {
  if (result.outcome === "failed") {
    return result.message || "WhatsApp didn't accept this template.";
  }
  const approved = String(result.status || "").toUpperCase() === "APPROVED";
  if (result.outcome === "already_existed") {
    return approved
      ? "Already in your account, and selected."
      : "Already in your account and selected. Waiting for WhatsApp to approve it.";
  }
  return approved
    ? "Created and selected."
    : "Created and selected. Waiting for WhatsApp to approve it, which usually takes a few minutes.";
};
