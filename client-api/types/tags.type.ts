export type TagMode = "manual" | "bot_decides";
export type TagChannelScope = "all" | "whatsapp" | "instagram";
export type TagAutomationTrigger = "keyword" | "ai" | "inactivity";
export type TagStatus = "active" | "archived";

export interface TagAutomation {
  trigger: TagAutomationTrigger;
  addKeywords?: string[];
  removeKeywords?: string[];
  confidenceThreshold?: number;
  inactiveAfterDays?: number;
  reactivateOnReply?: boolean;
}

export interface Tag {
  id: string;
  _id: string;
  orgId: string;
  name: string;
  normalizedName: string;
  description?: string;
  mode: TagMode;
  channelScope: TagChannelScope;
  automation?: TagAutomation;
  cooldownSeconds: number;
  status: TagStatus;
  createdAt: string;
  updatedAt: string;
  /**
   * One of the tags Whatching adds by itself (General, Not on WhatsApp,
   * Imported from WhatsApp app, Instagram, Store customer): it can be put
   * on contacts by hand, but not deleted or given automatic rules.
   */
  addedByWhatching?: boolean;
  /** For a Whatching tag: what it means, in one plain line. */
  about?: string;
  /** With ?withCounts=true: how many contacts have it. */
  contactCount?: number;
}

export interface TagsResponse {
  status: string;
  data: {
    tags: Tag[];
  };
}

export interface TagResponse {
  status: string;
  data: {
    tag: Tag;
    tags?: string[];
  };
}

export interface CreateTagPayload {
  name: string;
  description?: string;
  mode?: TagMode;
  channelScope?: TagChannelScope;
  automation?: TagAutomation;
  cooldownSeconds?: number;
}

export type UpdateTagPayload = Partial<Omit<CreateTagPayload, "name">>;
