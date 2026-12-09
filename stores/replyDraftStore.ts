import { create } from "zustand";

// Each chat keeps its own unsent reply, like WhatsApp (owner, 9 Dec):
// switching chats, or going back to the list on a phone, keeps what was
// typed. Kept for this visit only, and per person and workspace, so a
// teammate signing in on the same browser doesn't see it.

export const draftKey = (
  userId: string | null | undefined,
  orgId: string | null | undefined,
  conversationId: string
) => `${userId || ""}:${orgId || ""}:${conversationId}`;

type DraftUpdate = string | ((current: string) => string);

interface ReplyDraftState {
  drafts: Record<string, string>;
  setDraft: (key: string, update: DraftUpdate) => void;
}

export const useReplyDraftStore = create<ReplyDraftState>()((set) => ({
  drafts: {},
  setDraft: (key, update) =>
    set((state) => {
      const current = state.drafts[key] || "";
      const next = typeof update === "function" ? update(current) : update;
      if (next === current) return state;
      const drafts = { ...state.drafts };
      if (next) drafts[key] = next;
      else delete drafts[key];
      return { drafts };
    })
}));
