import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";

import { getMyOrganizations } from "@/client-api/functions/organizations";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { formatUnreadBadge } from "@/stores/inboxUnreadStore";
import { useAuthStore } from "@/stores/authStore";
import { Organization, useOrganizationStore } from "@/stores/organizationStore";
import { cn } from "@/lib/utils";
import { workspaceNeedsSetup, workspacePlanLabel } from "@/lib/workspaces";

// Search appears once the list is long enough to need it.
const SEARCH_FROM = 7;

export function WorkspaceInitial({
  name,
  className
}: {
  name?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground",
        className
      )}
    >
      {name?.trim().charAt(0).toUpperCase() || "W"}
    </span>
  );
}

/** Unread chats as a count, or a red dot when setup isn't finished. */
function WorkspaceSignal({ workspace }: { workspace: Organization }) {
  const unread = formatUnreadBadge(workspace.unreadConversationCount || 0);
  if (unread) {
    return (
      <span
        className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground"
        aria-label={`${unread} unread ${unread === "1" ? "chat" : "chats"}`}
      >
        {unread}
      </span>
    );
  }
  if (workspaceNeedsSetup(workspace)) {
    return (
      <span
        className="ml-auto size-2 shrink-0 rounded-full bg-red-500"
        aria-label="Needs setup"
      />
    );
  }
  return null;
}

/**
 * The workspace, at the top of the sidebar: its initial, name and plan,
 * and a list to switch with each one's unread chats or a dot when setup
 * isn't finished. Icons-only, just the initial with a tooltip.
 */
export function WorkspaceSwitcher({
  collapsed = false
}: {
  collapsed?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?._id);
  const { activeOrganization, organizations, setActiveOrganization } =
    useOrganizationStore();
  const [query, setQuery] = useState("");

  // Same request as the Workspaces page, for each one's unread and setup.
  const { data } = useQuery({
    queryKey: ["organizations", userId],
    queryFn: getMyOrganizations,
    enabled: Boolean(userId),
    staleTime: 60_000
  });
  // The active workspace in the store is read again on every page and right
  // after a payment syncs; this list can be a minute old. Its plan comes
  // from the store, so a new plan shows at once, not "No plan" until a
  // reload.
  const workspaces = useMemo(
    () =>
      (data?.data.organizations || organizations).map((item) =>
        item._id === activeOrganization?._id
          ? { ...item, ...activeOrganization }
          : item
      ),
    [activeOrganization, data, organizations]
  );
  const active =
    workspaces.find((item) => item._id === activeOrganization?._id) ||
    activeOrganization;
  const othersWithUnread = workspaces.some(
    (item) =>
      item._id !== activeOrganization?._id &&
      (item.unreadConversationCount || 0) > 0
  );

  const shown = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term
      ? workspaces.filter((item) => item.name.toLowerCase().includes(term))
      : workspaces;
  }, [query, workspaces]);

  const switchTo = (workspace: Organization) => {
    if (workspace._id === activeOrganization?._id) return;
    setActiveOrganization(workspace);
    queryClient.invalidateQueries({ queryKey: ["membership"] });
    router.push("/overview");
  };

  const trigger = (
    <button
      type="button"
      aria-label={`Workspace: ${active?.name || "none"}. Switch workspace`}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-2.5 rounded-md text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        collapsed ? "justify-center p-1.5" : "px-2 py-1.5"
      )}
    >
      <WorkspaceInitial name={active?.name} />
      {!collapsed && (
        <span className="min-w-0 flex-1">
          <span
            className="block truncate text-sm font-semibold"
            title={active?.name}
          >
            {active?.name || "Choose a workspace"}
          </span>
          {active && (
            <span className="block truncate text-xs text-muted-foreground">
              {workspacePlanLabel(active)}
            </span>
          )}
        </span>
      )}
      {!collapsed && (
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      )}
      {othersWithUnread && (
        <span
          className={cn(
            "absolute size-2 rounded-full bg-primary ring-2 ring-white",
            collapsed ? "top-1 right-1" : "top-1.5 right-1.5"
          )}
          aria-label="Another workspace has unread chats"
        />
      )}
    </button>
  );

  return (
    <DropdownMenu onOpenChange={(open) => !open && setQuery("")}>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="right">
            {active?.name || "Workspace"} · Switch workspace
          </TooltipContent>
        </Tooltip>
      ) : (
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      )}
      <DropdownMenuContent
        side={collapsed ? "right" : "bottom"}
        align="start"
        className="w-72"
      >
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Workspaces
        </DropdownMenuLabel>
        {workspaces.length >= SEARCH_FROM && (
          <div className="relative px-1 pb-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => event.stopPropagation()}
              placeholder="Find a workspace"
              aria-label="Find a workspace"
              className="h-8 w-full rounded-sm border bg-white pr-2 pl-7 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        )}
        <div className="max-h-72 overflow-y-auto">
          {shown.map((workspace) => {
            const isActive = workspace._id === activeOrganization?._id;
            return (
              <DropdownMenuItem
                key={workspace._id}
                onSelect={() => switchTo(workspace)}
                className="gap-2.5 py-2"
              >
                <WorkspaceInitial
                  name={workspace.name}
                  className="size-7 text-xs"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className="block truncate text-sm font-medium"
                    title={workspace.name}
                  >
                    {workspace.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {workspacePlanLabel(workspace)}
                  </span>
                </span>
                {isActive ? (
                  <Check
                    className="ml-auto size-4 shrink-0 text-primary"
                    aria-label="Current workspace"
                  />
                ) : (
                  <WorkspaceSignal workspace={workspace} />
                )}
              </DropdownMenuItem>
            );
          })}
          {shown.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              No workspace matches.
            </p>
          )}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/workspaces")}>
          All workspaces
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
