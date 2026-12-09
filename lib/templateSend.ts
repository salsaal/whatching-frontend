// Building the components for a template sent from the inbox.

import type { TemplateSendComponent } from "@/client-api/types/chat.type";
import type { MediaAsset } from "@/client-api/types/media.type";
import type {
  MessageTemplate,
  TemplateComponent
} from "@/client-api/types/templates.type";
import { isStopPromotionsLabel } from "@/lib/drips";

export type TemplateVariable = {
  key: string;
  label: string;
};

export type TemplateMediaHeaderComponent = TemplateComponent & {
  format: "IMAGE" | "VIDEO" | "DOCUMENT";
};

export const getTemplateComponent = (
  template: MessageTemplate | null | undefined,
  type: TemplateComponent["type"]
) => template?.components.find((component) => component.type === type) || null;

export const extractTemplateVariables = (
  template: MessageTemplate | null | undefined
): TemplateVariable[] => {
  const bodyText = getTemplateComponent(template, "BODY")?.text || "";
  const seen = new Set<string>();
  const variables: TemplateVariable[] = [];

  for (const match of bodyText.matchAll(/{{\s*([^}]+?)\s*}}/g)) {
    const key = match[1].trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    variables.push({ key, label: `{{${key}}}` });
  }

  return variables;
};

export const getTemplateQuickReplyButtons = (
  template: MessageTemplate | null
) => {
  const buttonComponent = getTemplateComponent(template, "BUTTONS");
  return (
    (buttonComponent?.buttons || [])
      .map((button, index) => ({ button, index }))
      // "Stop promotions" stops offers by itself; it never starts a flow.
      .filter(
        ({ button }) =>
          button.type === "QUICK_REPLY" && !isStopPromotionsLabel(button.text)
      )
  );
};

export const getTemplateMediaHeader = (
  template: MessageTemplate | null
): TemplateMediaHeaderComponent | null => {
  const header = getTemplateComponent(template, "HEADER");
  if (
    header?.format === "IMAGE" ||
    header?.format === "VIDEO" ||
    header?.format === "DOCUMENT"
  ) {
    return header as TemplateMediaHeaderComponent;
  }
  return null;
};

export const buildTemplateComponents = ({
  template,
  variables,
  buttonPayloads,
  headerMedia
}: {
  template: MessageTemplate;
  variables: Record<string, string>;
  buttonPayloads: Record<string, string>;
  headerMedia: MediaAsset | null;
}): TemplateSendComponent[] => {
  const components: TemplateSendComponent[] = [];
  const mediaHeader = getTemplateMediaHeader(template);

  if (mediaHeader && headerMedia?.cloudinaryUrl) {
    const mediaType = mediaHeader.format.toLowerCase();
    components.push({
      type: "header",
      parameters: [
        {
          type: mediaType,
          [mediaType]: { link: headerMedia.cloudinaryUrl }
        }
      ]
    });
  }

  const bodyVariables = extractTemplateVariables(template);
  if (bodyVariables.length) {
    components.push({
      type: "body",
      parameters: bodyVariables.map((variable) => ({
        type: "text",
        text: variables[variable.key]?.trim() || ""
      }))
    });
  }

  getTemplateQuickReplyButtons(template).forEach(({ index }) => {
    const payload = buttonPayloads[String(index)]?.trim();
    if (!payload) return;
    components.push({
      type: "button",
      sub_type: "quick_reply",
      index,
      parameters: [{ type: "payload", payload }]
    });
  });

  return components;
};
