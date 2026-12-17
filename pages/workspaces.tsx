"use client";

import { safeNextPath } from "@/lib/shopify";
import { ArrowLeft, ChevronRight, Plus, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  getMyOrganizations,
  setupOrganization
} from "@/client-api/functions/organizations";
import { UserMenu } from "@/components/account/UserMenu";
import { WorkspaceInitial } from "@/components/app/WorkspaceSwitcher";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ListLoadingSkeleton } from "@/components/ui/loading-skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import assets from "@/json/assets";
import { formatRelative } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";
import {
  NEW_WORKSPACE_PATH,
  readWorkspaceSort,
  saveWorkspaceSort,
  sortWorkspaces,
  workspaceNeedsSetup,
  workspaceNextStep,
  workspaceNumbersLabel,
  workspacePlanLabel,
  WorkspaceSort,
  workspacesTotalsLine
} from "@/lib/workspaces";
import { useAuthStore } from "@/stores/authStore";
import { formatUnreadBadge } from "@/stores/inboxUnreadStore";
import { Organization, useOrganizationStore } from "@/stores/organizationStore";

const roleLabel: Record<NonNullable<Organization["myRole"]>, string> = {
  owner: "Owner",
  admin: "Admin",
  agent: "Agent"
};

// Search and sort only help once the list is longer than a glance.
const TOOLS_FROM = 4;

const SORTS: { value: WorkspaceSort; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "name", label: "Name" },
  { value: "unread", label: "Unread" }
];

/** "Last message 2 h ago"; nothing when the backend doesn't say yet. */
const lastMessageLabel = (workspace: Organization) => {
  if (workspace.lastMessageAt === undefined) return null;
  if (!workspace.lastMessageAt) return "No messages yet";
  const relative = formatRelative(workspace.lastMessageAt);
  return `Last message ${relative === "Just now" ? "just now" : relative}`;
};

function WorkspaceRow({
  workspace,
  isLastOpened,
  onOpen
}: {
  workspace: Organization;
  isLastOpened: boolean;
  /** Opens the workspace, on Overview or the given page. */
  onOpen: (path?: string) => void;
}) {
  const unread = formatUnreadBadge(workspace.unreadConversationCount || 0);
  const numbers = workspaceNumbersLabel(workspace);
  const lastMessage = lastMessageLabel(workspace);
  const nextStep = workspaceNextStep(workspace);
  const details = [
    workspace.myRole ? roleLabel[workspace.myRole] : null,
    numbers || "No number yet",
    workspacePlanLabel(workspace)
  ].filter(Boolean);

  return (
    <li className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5">
      <WorkspaceInitial name={workspace.name} className="size-9" />
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
        <div className="min-w-0 sm:flex-1">
          <div className="flex min-w-0 items-center gap-2">
            {/* The name's button covers the whole row (after:inset-0). */}
            <button
              type="button"
              onClick={() => onOpen()}
              className="min-w-0 cursor-pointer truncate text-left font-semibold group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
              title={workspace.name}
            >
              {workspace.name}
            </button>
            {isLastOpened && (
              <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                Last opened
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {details.join(" · ")}
          </p>
        </div>
        {(nextStep || lastMessage) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:mt-0 sm:shrink-0 sm:justify-end">
            {nextStep && (
              <button
                type="button"
                onClick={() => onOpen(nextStep.path)}
                className="relative z-10 cursor-pointer font-semibold text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {nextStep.label}
              </button>
            )}
            {lastMessage && (
              <span className="text-muted-foreground">{lastMessage}</span>
            )}
          </div>
        )}
      </div>
      {unread && (
        // The count opens this workspace's inbox; the rest of the row opens
        // Overview. The padding gives fingers a bigger target.
        <button
          type="button"
          onClick={() => onOpen("/conversations")}
          aria-label={`Open the inbox: ${unread} unread ${unread === "1" ? "chat" : "chats"}`}
          title="Open the inbox"
          className="group/unread relative z-10 -m-2 shrink-0 cursor-pointer rounded-full p-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground transition group-hover/unread:ring-4 group-hover/unread:ring-primary/20">
            {unread}
          </span>
        </button>
      )}
      <ChevronRight
        aria-hidden
        className="hidden size-4 shrink-0 text-muted-foreground sm:block"
      />
    </li>
  );
}

function Workspaces() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  // The chosen sort is remembered in this browser (read after mount, so
  // the server render can't disagree).
  const [sort, setSortState] = useState<WorkspaceSort>("recent");
  useEffect(() => setSortState(readWorkspaceSort()), []);
  const setSort = (value: WorkspaceSort) => {
    setSortState(value);
    saveWorkspaceSort(value);
  };
  const [needsSetupOnly, setNeedsSetupOnly] = useState(false);
  const user = useAuthStore((state) => state.user);
  const {
    organizations,
    activeOrganization,
    setOrganizations,
    addOrganization,
    setActiveOrganization
  } = useOrganizationStore();

  const { data: organizationsData, isLoading } = useQuery({
    queryKey: ["organizations", user?._id],
    queryFn: getMyOrganizations,
    enabled: Boolean(user?._id)
  });

  const handleOpen = (workspace: Organization, path = "/overview") => {
    setActiveOrganization(workspace);
    queryClient.invalidateQueries({ queryKey: ["membership"] });
    router.push(path);
  };

  const { mutate: createOrganization, isPending: isCreating } = useMutation({
    mutationFn: setupOrganization,
    onSuccess: (data) => {
      const created = data.data.organization;
      addOrganization(created);
      setName("");
      setIsCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["organizations", user?._id] });
      // A first workspace goes straight on to connecting; no toast needed.
      if (!isEmpty) toast.success("Workspace created");
      // Straight into it, on the connect-a-number step: the person who
      // adds a workspace is its owner.
      handleOpen(created, NEW_WORKSPACE_PATH);
    }
  });

  const handleCreate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error(
        isEmpty ? "Add your business name." : "Give the workspace a name."
      );
      return;
    }
    createOrganization({ name: name.trim() });
  };

  useEffect(() => {
    if (organizationsData?.data.organizations) {
      setOrganizations(organizationsData.data.organizations);
    }
  }, [organizationsData, setOrganizations]);

  // Straight after login, someone with one workspace goes into it; the list
  // is for choosing between two or more.
  const fromLogin = router.query.from === "login";
  const onlyWorkspace =
    organizationsData?.data.organizations.length === 1
      ? organizationsData.data.organizations[0]
      : null;
  // next: where it was going, e.g. the WhatsApp step after confirming an
  // email from the Shopify app.
  const nextPath = safeNextPath(router.query.next);
  useEffect(() => {
    if (!fromLogin || !onlyWorkspace) return;
    setActiveOrganization(onlyWorkspace);
    queryClient.invalidateQueries({ queryKey: ["membership"] });
    router.replace(nextPath || "/overview");
  }, [
    fromLogin,
    nextPath,
    onlyWorkspace,
    queryClient,
    router,
    setActiveOrganization
  ]);

  // The API's list once loaded; the saved one meanwhile.
  const workspaces = useMemo(
    () => organizationsData?.data.organizations || organizations,
    [organizations, organizationsData]
  );
  const lastOpened = activeOrganization
    ? workspaces.find((item) => item._id === activeOrganization._id) ||
      activeOrganization
    : null;
  const needsSetupCount = workspaces.filter(workspaceNeedsSetup).length;
  const showTools = workspaces.length >= TOOLS_FROM;

  const shown = useMemo(() => {
    const term = showTools ? query.trim().toLowerCase() : "";
    const filtered = workspaces.filter(
      (workspace) =>
        (!term || workspace.name.toLowerCase().includes(term)) &&
        (!needsSetupOnly || workspaceNeedsSetup(workspace))
    );
    return sortWorkspaces(filtered, showTools ? sort : "recent");
  }, [needsSetupOnly, query, showTools, sort, workspaces]);

  const addButton = (
    <Button onClick={() => setIsCreateOpen(true)} className="shrink-0">
      <Plus className="size-4" />
      Add workspace
    </Button>
  );
  const isEmpty = !isLoading && workspaces.length === 0;

  return (
    <div className="min-h-screen bg-[#f7faf8] text-foreground">
      <header className="sticky top-0 z-20 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Image
            src={assets.whatchingLogo}
            alt="Whatching"
            width={120}
            height={34}
          />
          <UserMenu />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {lastOpened && (
          <Link
            href="/overview"
            className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">Back to {lastOpened.name}</span>
          </Link>
        )}

        {!isEmpty && (
          <div>
            <div className="flex items-center justify-between gap-4">
              <h1 className="font-heading text-2xl font-semibold">
                Workspaces
              </h1>
              {addButton}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Open a workspace, or add one for another business or client.
            </p>
          </div>
        )}

        {isLoading ? (
          <ListLoadingSkeleton rows={3} />
        ) : isEmpty ? (
          // A new customer: no "workspace" talk, just their business name;
          // then the connect-a-number popup on Overview, as from Add.
          <form
            onSubmit={handleCreate}
            className="mx-auto mt-6 max-w-md space-y-5 rounded-lg bg-white p-6 shadow-xs sm:mt-12 sm:p-8"
          >
            <h1 className="font-heading text-2xl font-semibold">
              What&apos;s your business called?
            </h1>
            <div>
              <label
                htmlFor="business-name"
                className="mb-2 block text-sm font-medium"
              >
                Business name
              </label>
              <Input
                id="business-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Emma's Linen House"
                autoFocus
              />
            </div>
            <Button type="submit" className="w-full" isLoading={isCreating}>
              Continue
            </Button>
          </form>
        ) : (
          <section className="overflow-hidden rounded-lg bg-white shadow-xs">
            <div className="flex flex-col gap-3 border-b px-4 py-3 sm:px-5 lg:flex-row lg:items-center">
              <p className="text-sm font-medium lg:flex-1">
                {workspacesTotalsLine(workspaces)}
              </p>
              {showTools && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full lg:w-56">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Find a workspace"
                      aria-label="Find a workspace"
                      className="h-9 pl-8"
                    />
                  </div>
                  <Select
                    value={sort}
                    onValueChange={(value) => setSort(value as WorkspaceSort)}
                  >
                    <SelectTrigger
                      className="h-9 w-auto bg-white"
                      aria-label="Sort workspaces"
                    >
                      <span className="text-muted-foreground">Sort:</span>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                      {SORTS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {needsSetupCount > 0 && (
                    <button
                      type="button"
                      aria-pressed={needsSetupOnly}
                      onClick={() => setNeedsSetupOnly((value) => !value)}
                      className={cn(
                        "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        needsSetupOnly
                          ? "border-primary bg-primary/10 text-primary"
                          : "bg-white hover:bg-muted"
                      )}
                    >
                      <span
                        aria-hidden
                        className="size-2 rounded-full bg-red-500"
                      />
                      Needs setup ({needsSetupCount})
                    </button>
                  )}
                </div>
              )}
            </div>
            {shown.length ? (
              <ul className="divide-y">
                {shown.map((workspace) => (
                  <WorkspaceRow
                    key={workspace._id}
                    workspace={workspace}
                    isLastOpened={workspace._id === lastOpened?._id}
                    onOpen={(path) => handleOpen(workspace, path)}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                No workspace matches.
              </p>
            )}
          </section>
        )}
      </main>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a workspace</DialogTitle>
            <DialogDescription>
              Start with a name. Next, you&apos;ll connect its WhatsApp number.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label
                htmlFor="workspace-name"
                className="mb-2 block text-sm font-medium"
              >
                Workspace name
              </label>
              <Input
                id="workspace-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme Support"
                autoFocus
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={isCreating}>
                <Plus className="size-4" />
                Add workspace
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default Workspaces;
