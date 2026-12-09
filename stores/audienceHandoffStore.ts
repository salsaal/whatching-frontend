import { create } from "zustand";

import type { AudienceFilter } from "@/client-api/types/subscribers.type";

/**
 * Contacts' "Use these" → "Send a broadcast": the filter the new broadcast
 * starts with. Kept in memory only (never in the address), read once by the
 * broadcast wizard.
 */
export const useAudienceHandoffStore = create<{
  filter: AudienceFilter | null;
  setFilter: (filter: AudienceFilter | null) => void;
}>((set) => ({
  filter: null,
  setFilter: (filter) => set({ filter })
}));
