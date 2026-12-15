import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useHasUsedFreeTrial } from "@/hooks/useHasUsedFreeTrial";
import { useTrialAvailability } from "@/hooks/useTrialAvailability";
import { canOfferFreeTrial } from "@/lib/freeTrial";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Whether "Start free trial" replaces "Choose a plan" here. False while the
 * checks load, so the usual wording shows rather than a wrong offer.
 */
export function useFreeTrialOffer() {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const trialUnavailable = useAuthStore((state) => state.trialUnavailable);
  const { isOwner, isLoading: isMembershipLoading } = useCurrentMembership();
  const { hasUsedTrial, isLoading: isTrialCheckLoading } =
    useHasUsedFreeTrial();
  const availability = useTrialAvailability();
  const isLoading =
    isMembershipLoading || isTrialCheckLoading || availability.isLoading;
  return {
    isLoading,
    offerTrial:
      !isLoading &&
      canOfferFreeTrial({
        organization,
        isOwner,
        hasUsedTrial: hasUsedTrial || trialUnavailable,
        trialUnavailable: availability.unavailable
      })
  };
}
