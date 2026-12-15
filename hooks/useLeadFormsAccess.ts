import { useQuery } from "@tanstack/react-query";

import { getLeadFormsOverview } from "@/client-api/functions/leadForms";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { isLeadFormsEnabled } from "@/lib/leadForms";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * The Lead forms overview, shared by every lead forms screen. Only asked for
 * once the app has its config id, by people who can see contacts.
 */
export function useLeadFormsOverview() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { can } = useCurrentMembership();
  const enabled =
    isLeadFormsEnabled() && Boolean(orgId) && can("contacts:view");
  const query = useQuery({
    queryKey: ["lead-forms", orgId],
    queryFn: getLeadFormsOverview,
    enabled
  });
  return { ...query, enabled };
}

/**
 * Whether this workspace sees lead forms at all: the app's config id and the
 * server's `available` switch (open only for listed workspaces until Meta
 * approves). When it's off, every entry point is hidden, with no upgrade
 * prompt; `allowed` (the plan) only matters once it's on.
 */
export function useLeadFormsAvailable() {
  const { data, enabled, isLoading } = useLeadFormsOverview();
  return {
    available: enabled && data?.data.available === true,
    isChecking: enabled && isLoading
  };
}
