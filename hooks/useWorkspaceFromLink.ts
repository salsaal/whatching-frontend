import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import { useEffect, useRef } from "react";

import { getMyOrganizations } from "@/client-api/functions/organizations";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * A link that names its workspace (?workspace=<id>, from the Shopify app)
 * opens in that workspace: switch to it, then drop workspace and from from
 * the address (connectMeta stays, for Overview). Someone signed in to an
 * account that isn't in that workspace gets `notMember`, so nothing is
 * connected to the wrong workspace.
 */
export function useWorkspaceFromLink() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const wanted =
    typeof router.query.workspace === "string" ? router.query.workspace : null;
  const userId = useAuthStore((state) => state.user?._id);
  const hasToken = useAuthStore((state) => Boolean(state.token));
  const activeId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const setActiveOrganization = useOrganizationStore(
    (state) => state.setActiveOrganization
  );
  const setOrganizations = useOrganizationStore(
    (state) => state.setOrganizations
  );

  const list = useQuery({
    queryKey: ["organizations", userId],
    queryFn: getMyOrganizations,
    enabled: Boolean(wanted && hasToken && userId)
  });
  const organizations = list.data?.data.organizations;
  const found =
    wanted && organizations
      ? organizations.find((item) => item._id === wanted)
      : undefined;
  const notMember = Boolean(wanted && organizations && !found);

  const handledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted || !found || !organizations) return;
    if (handledRef.current === wanted) return;
    handledRef.current = wanted;
    if (activeId !== found._id) {
      setOrganizations(organizations);
      setActiveOrganization(found);
      queryClient.invalidateQueries({ queryKey: ["membership"] });
    }
    const rest = { ...router.query };
    delete rest.workspace;
    delete rest.from;
    router.replace({ pathname: router.pathname, query: rest }, undefined, {
      shallow: true
    });
  }, [
    activeId,
    found,
    organizations,
    queryClient,
    router,
    setActiveOrganization,
    setOrganizations,
    wanted
  ]);

  return {
    /** Still choosing the linked workspace: wait before acting on the page. */
    isPending: Boolean(wanted) && !notMember && !list.isError,
    notMember
  };
}
