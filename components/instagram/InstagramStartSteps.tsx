import { useQuery } from "@tanstack/react-query";

import {
  getInstagramAutomationSettings,
  getInstagramCanvases,
  getInstagramOverview
} from "@/client-api/functions/instagram";
import { StartSteps } from "@/components/bot/StartSteps";
import {
  answeringInstagramFlow,
  instagramStartSteps,
  showInstagramStartSteps
} from "@/lib/instagram";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * The bot's "Where to start", for Instagram: shown on Home and DMs until a
 * flow answers DMs and a comment reply is on. Nothing shows while loading.
 */
export function InstagramStartSteps() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { data: canvasesData } = useQuery({
    queryKey: ["instagram-canvases", orgId],
    queryFn: getInstagramCanvases,
    enabled: Boolean(orgId)
  });
  const { data: settingsData } = useQuery({
    queryKey: ["instagram-automation-settings", orgId],
    queryFn: getInstagramAutomationSettings,
    enabled: Boolean(orgId)
  });
  const { data: overviewData } = useQuery({
    queryKey: ["instagram-overview", orgId],
    queryFn: getInstagramOverview,
    enabled: Boolean(orgId),
    refetchInterval: 60_000
  });
  const canvases = canvasesData?.data.canvases;
  const settings = settingsData?.data.settings;
  const overview = overviewData?.data.overview;
  if (!canvases || !settings || !overview) return null;

  const input = {
    hasFlow: canvases.length > 0,
    hasAnsweringFlow:
      Boolean(settings.isAutomationEnabled) &&
      Boolean(answeringInstagramFlow(canvases)),
    hasCommentReply: overview.comments.rulesOn > 0,
    isAiOn: Boolean(settings.isAiEnabled)
  };
  if (!showInstagramStartSteps(input)) return null;
  return <StartSteps steps={instagramStartSteps(input)} />;
}
