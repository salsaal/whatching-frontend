import { useQuery } from "@tanstack/react-query";

import { getTagEffects } from "@/client-api/functions/subscribers";
import { tagEffectHint } from "@/lib/tagEffects";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * What adding each tag does to drips, as a hint for a tag picker ("Starts
 * the drip “Welcome series”"). Loads once the picker is in use.
 */
export function useTagEffectHint(enabled = true) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { data } = useQuery({
    queryKey: ["tag-effects", orgId],
    queryFn: () => getTagEffects(),
    enabled: enabled && Boolean(orgId),
    staleTime: 60_000
  });
  const effects = data?.data.tags;
  return (name: string) => tagEffectHint(effects, name);
}
