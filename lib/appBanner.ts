// The banner under the top bar: one at a time, the most urgent first.
// A paused workspace has its own notice (on full-screen pages too), so no
// other banner shows with it.

export type AppBannerKind =
  | "whatsapp"
  | "paymentFailed"
  | "cancelled"
  | "trialEnding"
  | "freeEnding"
  | "noPlan";

export const pickAppBanner = (state: {
  isPaused: boolean;
  /** Full-screen pages (inbox, flow editors) have no top bar or banners. */
  hideHeader: boolean;
  whatsappNeedsConnecting: boolean;
  paymentFailed: boolean;
  cancelled: boolean;
  /** The free trial's last 3 days, nothing subscribed yet. */
  trialEnding?: boolean;
  freeEnding: boolean;
  noPlan: boolean;
}): AppBannerKind | null => {
  if (state.isPaused || state.hideHeader) return null;
  if (state.whatsappNeedsConnecting) return "whatsapp";
  if (state.paymentFailed) return "paymentFailed";
  if (state.cancelled) return "cancelled";
  if (state.trialEnding) return "trialEnding";
  if (state.freeEnding) return "freeEnding";
  if (state.noPlan) return "noPlan";
  return null;
};
