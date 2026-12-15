import { useQuery } from "@tanstack/react-query";

import { getLeadFormsOverview } from "@/client-api/functions/leadForms";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { leadFormsLoginId } from "@/lib/leadForms";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * The Lead forms overview, shared by every lead forms screen. Asked for by
 * people who can see contacts; the server decides the rest.
 */
export function useLeadFormsOverview() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { can } = useCurrentMembership();
  const enabled = Boolean(orgId) && can("contacts:view");
  const query = useQuery({
    queryKey: ["lead-forms", orgId],
    queryFn: getLeadFormsOverview,
    enabled,
    staleTime: 60_000
  });
  const overview = enabled ? query.data?.data : undefined;
  const loginId = leadFormsLoginId(overview?.loginConfigId);
  return {
    ...query,
    enabled,
    /** The Facebook login setup to use; "" when there's none. */
    loginId,
    /**
     * Whether this workspace sees lead forms at all: the server's
     * `available` switch (open only for listed workspaces until Meta
     * approves) and a login setup from the server or the app. When it's
     * off, every entry point is hidden, with no upgrade prompt; `allowed`
     * (the plan) only matters once it's on.
     */
    available: overview?.available === true && Boolean(loginId)
  };
}

export function useLeadFormsAvailable() {
  const { available, enabled, isLoading } = useLeadFormsOverview();
  return { available, isChecking: enabled && isLoading };
}
