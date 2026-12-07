// A workspace (organisation in the API) as the switcher and the workspaces
// page describe it.

import type { Organization } from "@/stores/organizationStore";
import { getPlanByTier } from "@/lib/billing";

export const isWorkspaceConnected = (workspace: Organization) =>
  workspace.metaConfig?.status === "ready";

export const hasWorkspacePlan = (workspace: Organization) =>
  Boolean(workspace.planTier) && workspace.planTier !== "none";

/** Not connected to WhatsApp, or no plan: something to finish there. */
export const workspaceNeedsSetup = (workspace: Organization) =>
  !isWorkspaceConnected(workspace) || !hasWorkspacePlan(workspace);

export const workspacePlanLabel = (workspace: Organization) =>
  hasWorkspacePlan(workspace)
    ? getPlanByTier(workspace.planTier)?.name || workspace.planTier
    : "No plan";

/** Where finishing setup starts: owners connect WhatsApp from Overview. */
export const setupPathFor = (workspace: Organization) =>
  workspace.myRole === "owner" ? "/overview?connectMeta=1" : "/overview";
