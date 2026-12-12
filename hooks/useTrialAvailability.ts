import { useQuery } from "@tanstack/react-query";

import { getTrialAvailability } from "@/client-api/functions/organizations";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * Whether "Start free trial" can be offered here, from the server (owner
 * only). `unavailable` is true only on a clear "no"; while loading, on an
 * error, or for non-owners it stays false and the app's own checks apply.
 */
export function useTrialAvailability() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { isOwner } = useCurrentMembership();

  const { data, isLoading } = useQuery({
    queryKey: ["trial-availability", orgId],
    queryFn: getTrialAvailability,
    enabled: Boolean(orgId) && isOwner,
    staleTime: 60_000,
    retry: false,
    meta: { showToast: false }
  });

  const unavailable = data?.data.trialAvailable === false;
  return {
    unavailable,
    message: unavailable ? data?.data.trialUnavailableMessage || null : null,
    isLoading: Boolean(orgId) && isOwner && isLoading
  };
}
