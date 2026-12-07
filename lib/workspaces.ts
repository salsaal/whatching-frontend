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

/** "+91 98765 43210 +1": the first number, then how many more. */
export const workspaceNumbersLabel = (workspace: Organization) => {
  const first = workspace.activePhoneNumbers?.[0];
  const firstLabel =
    first?.displayPhoneNumber ||
    first?.verifiedName ||
    workspace.metaConfig?.displayPhoneNumber ||
    "";
  const count = Math.max(
    workspace.activePhoneNumberCount || 0,
    workspace.activePhoneNumbers?.length || 0
  );
  if (!firstLabel) return count > 0 ? `${count} numbers` : null;
  return count > 1 ? `${firstLabel} +${count - 1}` : firstLabel;
};

/**
 * At most one thing to do next, as a short link: connect a number first,
 * then choose a plan. Owners only; both are theirs to do.
 */
export const workspaceNextStep = (
  workspace: Organization
): { label: string; path: string } | null => {
  if (workspace.myRole !== "owner") return null;
  if (!isWorkspaceConnected(workspace)) {
    return { label: "Connect a number", path: setupPathFor(workspace) };
  }
  if (!hasWorkspacePlan(workspace)) {
    return { label: "Choose a plan", path: "/plans" };
  }
  return null;
};

export type WorkspaceSort = "recent" | "name" | "unread";

const SORT_KEY = "whatching:workspaces-sort";
const SORT_VALUES: WorkspaceSort[] = ["recent", "name", "unread"];

/** The sort last chosen in this browser, else Recent. */
export const readWorkspaceSort = (): WorkspaceSort => {
  try {
    const saved = window.localStorage.getItem(SORT_KEY);
    return SORT_VALUES.includes(saved as WorkspaceSort)
      ? (saved as WorkspaceSort)
      : "recent";
  } catch {
    return "recent";
  }
};

export const saveWorkspaceSort = (sort: WorkspaceSort) => {
  try {
    window.localStorage.setItem(SORT_KEY, sort);
  } catch {
    // Private mode: just for this visit.
  }
};

/** A new workspace opens on Overview's connect-a-number step. */
export const NEW_WORKSPACE_PATH = "/overview?connectMeta=1";

const lastMessageTime = (workspace: Organization) => {
  const time = workspace.lastMessageAt
    ? new Date(workspace.lastMessageAt).getTime()
    : 0;
  return Number.isFinite(time) ? time : 0;
};
const byName = (a: Organization, b: Organization) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/** Recent: latest message first, then by name. Unread: most first. */
export const sortWorkspaces = (
  workspaces: Organization[],
  sort: WorkspaceSort
) =>
  [...workspaces].sort((a, b) => {
    if (sort === "name") return byName(a, b);
    if (sort === "unread") {
      const unread =
        (b.unreadConversationCount || 0) - (a.unreadConversationCount || 0);
      if (unread) return unread;
    }
    return lastMessageTime(b) - lastMessageTime(a) || byName(a, b);
  });

/** "Across your 3 workspaces: 12 unread chats", or just the count. */
export const workspacesTotalsLine = (workspaces: Organization[]) => {
  const count = workspaces.length;
  const unread = workspaces.reduce(
    (sum, workspace) => sum + (workspace.unreadConversationCount || 0),
    0
  );
  const owned = `${count.toLocaleString("en-IN")} workspace${count === 1 ? "" : "s"}`;
  if (!unread) return owned;
  const chats = `${unread.toLocaleString("en-IN")} unread chat${unread === 1 ? "" : "s"}`;
  return count === 1
    ? `Your workspace: ${chats}`
    : `Across your ${owned}: ${chats}`;
};
