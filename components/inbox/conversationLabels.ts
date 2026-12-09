// Words, filters and chip colours for the inbox.

import type { ElementType } from "react";
import { Inbox, Instagram } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";

import type {
  Conversation,
  ConversationChannel,
  ConversationMode,
  ConversationStatus
} from "@/client-api/types/chat.type";
import { formatWhen } from "@/lib/displayFormat";
import { getString } from "@/lib/inbox";

export const statusOptions: Array<{
  value: ConversationStatus | "all";
  label: string;
}> = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "pending", label: "Pending" },
  { value: "resolved", label: "Resolved" }
];

export const modeOptions: Array<{
  value: ConversationMode | "all";
  label: string;
}> = [
  { value: "all", label: "All modes" },
  { value: "interactive", label: "Bot flow" },
  { value: "ai_fallback", label: "AI fallback" },
  { value: "agent_manual", label: "Agent manual" }
];

export const channelOptions: Array<{
  value: ConversationChannel | "all";
  label: string;
  icon: ElementType;
}> = [
  { value: "all", label: "All", icon: Inbox },
  { value: "whatsapp", label: "WhatsApp", icon: FaWhatsapp },
  { value: "instagram", label: "Instagram", icon: Instagram }
];

export const formatDateTime = (value?: string | null) => formatWhen(value);

// Who is answering the customer right now, in plain words.
export const replyingLabel = (conversation: Conversation) => {
  // The bot stays quiet while a chat is Pending, whatever its mode.
  if (conversation.status === "pending") return "Waiting for a person";
  if (conversation.mode === "agent_manual") {
    const name = getString(
      conversation.takeoverState?.manualTakeoverBy?.name,
      conversation.manualTakeoverBy?.name
    );
    return name ? `${name} is replying` : "A person is replying";
  }
  if (conversation.mode === "ai_fallback") return "AI assistant";
  return "Bot";
};

// Only a pause that hasn't run out yet is worth mentioning.
export const botPausedUntil = (conversation: Conversation) => {
  const until = conversation.botState?.automationPausedUntil;
  return until && new Date(until).getTime() > Date.now() ? until : null;
};

export const statusLabel: Record<ConversationStatus, string> = {
  open: "Open",
  pending: "Pending",
  resolved: "Resolved"
};
export const statusClass: Record<string, string> = {
  open: "bg-blue-50 text-blue-700",
  pending: "bg-amber-50 text-amber-700",
  resolved: "bg-primary/10 text-primary"
};

export const priorityClass: Record<string, string> = {
  high: "bg-destructive/10 text-destructive",
  normal: "bg-muted text-muted-foreground",
  low: "bg-slate-100 text-slate-600"
};

export const takeoverSourceLabel: Record<string, string> = {
  dashboard: "Dashboard",
  whatsapp_business_app: "WhatsApp Business app",
  instagram_app: "Instagram app",
  automation_handoff: "Automation handoff"
};
