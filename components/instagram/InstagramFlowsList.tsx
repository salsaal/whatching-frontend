import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, Instagram, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { toast } from "sonner";

import { getApiErrorMessage } from "@/client-api/functions/bot";
import {
  createInstagramCanvasFromStarter,
  deleteInstagramCanvas,
  listInstagramCanvasStarters,
  getInstagramAutomationSettings,
  getInstagramCanvases,
  updateInstagramCanvas
} from "@/client-api/functions/instagram";
import {
  InstagramCanvasRecord,
  InstagramCanvasStarter
} from "@/client-api/types/instagram.type";
import {
  NewFlowDialog,
  type StarterSource
} from "@/components/flows/NewFlowDialog";
import { FlowStatusPill } from "@/components/flows/FlowStatusPill";
import {
  getInstagramFlowStatus,
  instagramStarterOutline
} from "@/components/instagram/flow-editor/instagramFlow";
import { InstagramDmsSwitchCard } from "@/components/instagram/InstagramDmsSwitchCard";
import { InstagramStartSteps } from "@/components/instagram/InstagramStartSteps";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardGridLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { useOrganizationStore } from "@/stores/organizationStore";
import { formatWhen } from "@/lib/displayFormat";
import { flowDisplayName } from "@/lib/flowBuilder";
import {
  answeringInstagramFlow,
  INSTAGRAM_NOT_APPLIED_TEXT,
  instagramDeleteBlockedText,
  isInstagramFlowApplied
} from "@/lib/instagram";

const formatDate = (value?: string) => formatWhen(value);

const INSTAGRAM_STARTERS: StarterSource<InstagramCanvasStarter> = {
  key: ["instagram-canvas-starters"],
  list: listInstagramCanvasStarters,
  create: createInstagramCanvasFromStarter,
  outline: instagramStarterOutline
};

/** The Flows tab of /instagram: every flow, and which one is switched on. */
export function InstagramFlowsList({ username }: { username?: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const [renaming, setRenaming] = useState<InstagramCanvasRecord | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleting, setDeleting] = useState<InstagramCanvasRecord | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["instagram-canvases", orgId],
    queryFn: getInstagramCanvases,
    enabled: Boolean(orgId),
    // Saves and Activate in the editor change counts and status.
    refetchOnMount: "always"
  });
  const { data: settingsData } = useQuery({
    queryKey: ["instagram-automation-settings", orgId],
    queryFn: getInstagramAutomationSettings,
    enabled: Boolean(orgId)
  });
  const allCanvases = data?.data.canvases || [];
  // One rule for "answering" on the whole page (switched on and applied).
  const answeringId = answeringInstagramFlow(allCanvases)?._id;
  // The flow answering DMs comes first.
  const canvases = [...allCanvases].sort(
    (a, b) => Number(b._id === answeringId) - Number(a._id === answeringId)
  );
  // Deleting the flow that's switched on is refused; say why in the dialog.
  const deleteBlocked =
    deleting?.status === "active"
      ? instagramDeleteBlockedText(flowDisplayName(deleting.name))
      : null;
  const automationEnabled =
    settingsData?.data.settings.isAutomationEnabled !== false;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["instagram-canvases"] });

  const { mutate: renameFlow, isPending: isRenaming } = useMutation({
    mutationFn: updateInstagramCanvas,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Flow renamed.");
      setRenaming(null);
      void invalidate();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Couldn't rename this flow."))
  });

  const { mutate: deleteFlow, isPending: isDeleting } = useMutation({
    mutationFn: deleteInstagramCanvas,
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Flow deleted.");
      setDeleting(null);
      void invalidate();
    },
    onError: (error) =>
      setDeleteError(
        getApiErrorMessage(error, "Couldn't delete this flow. Try again.")
      )
  });

  return (
    <>
      <div className="space-y-6">
        {/* One box: the DMs switch, with the flow answering in it. */}
        <InstagramDmsSwitchCard username={username} />

        <InstagramStartSteps />

        {/* A plain header row, not a box, like the bot's Flows. */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-lg font-semibold">DM flows</h2>
          <Button
            type="button"
            className="cursor-pointer"
            onClick={() => setIsAdding(true)}
          >
            <Plus className="size-4" />
            Add flow
          </Button>
        </div>

        {isError && (
          <QueryErrorState message="Instagram flows could not be loaded." />
        )}

        <section className="grid gap-4 lg:grid-cols-3">
          {isLoading ? (
            <div className="lg:col-span-3">
              <CardGridLoadingSkeleton count={3} />
            </div>
          ) : canvases.length ? (
            canvases.map((canvas) => {
              const applied = isInstagramFlowApplied(canvas);
              const name = flowDisplayName(canvas.name);
              const isOn = canvas.status === "active";
              const pending = canvas.pendingChangeCount || 0;
              const status = getInstagramFlowStatus({
                automationEnabled,
                applied,
                isActive: isOn,
                pendingCount: pending,
                username
              });
              const blockCount =
                canvas.blockCount ?? canvas.draftState?.nodes?.length ?? 0;
              return (
                <div
                  key={canvas._id}
                  className="flex h-full flex-col gap-4 rounded-lg border bg-white p-5 shadow-xs transition hover:border-primary/40 hover:shadow-md"
                >
                  <div className="min-w-0">
                    <div className="flex items-start gap-2">
                      <Instagram className="mt-1.5 size-4 shrink-0 text-pink-600" />
                      <h3
                        className="line-clamp-2 break-words font-heading text-xl font-semibold"
                        title={name}
                      >
                        {name}
                      </h3>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-muted-foreground">
                        Updated {formatDate(canvas.updatedAt)}
                      </p>
                      {status.href ? (
                        <Link href={status.href} className="hover:opacity-80">
                          <FlowStatusPill
                            tone={status.tone}
                            label={status.label}
                          />
                        </Link>
                      ) : (
                        <FlowStatusPill
                          tone={status.tone}
                          label={status.label}
                        />
                      )}
                    </div>
                  </div>
                  <div className="space-y-1 text-sm">
                    {!applied && (
                      <p className="text-xs text-muted-foreground">
                        {INSTAGRAM_NOT_APPLIED_TEXT}
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      {blockCount} block{blockCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      className="cursor-pointer"
                      onClick={() => router.push(`/instagram/${canvas._id}`)}
                    >
                      <Edit3 className="size-4" />
                      Edit
                    </Button>
                    <div className="ml-auto flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="cursor-pointer text-muted-foreground"
                        aria-label={`Rename ${name}`}
                        title="Rename"
                        onClick={() => {
                          setRenameValue(name);
                          setRenaming(canvas);
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      {/* Not disabled while on: the dialog says why (a
                          hover tooltip never shows on a phone). */}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${name}`}
                        title="Delete"
                        disabled={isDeleting}
                        onClick={() => {
                          setDeleteError("");
                          setDeleting(canvas);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            !isError && (
              <div className="flex flex-col items-center justify-center rounded-lg bg-white p-10 text-center shadow-xs lg:col-span-3">
                <Instagram className="mb-3 size-10 text-pink-600" />
                <h2 className="font-heading text-2xl font-semibold">
                  No Instagram flows yet
                </h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  A flow answers people who message your Instagram account.
                </p>
                <Button
                  className="mt-4 cursor-pointer"
                  onClick={() => setIsAdding(true)}
                >
                  <Plus className="size-4" />
                  Add flow
                </Button>
              </div>
            )
          )}
        </section>
      </div>

      <Dialog
        open={Boolean(renaming)}
        onOpenChange={(open) => !open && !isRenaming && setRenaming(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename flow</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const name = renameValue.trim();
              if (!renaming || !name) return;
              renameFlow({ canvasId: renaming._id, name });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="instagram-flow-name">Flow name</Label>
              <Input
                id="instagram-flow-name"
                autoFocus
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenaming(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!renameValue.trim() || isRenaming}
              >
                {isRenaming && <Loader2 className="size-4 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && !isDeleting && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteBlocked
                ? "Switch this flow off first"
                : "Delete this flow?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteBlocked ||
                `This deletes “${flowDisplayName(deleting?.name)}”. You can't undo this.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p className="text-sm text-destructive" role="alert">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              {deleteBlocked ? "OK" : "Cancel"}
            </AlertDialogCancel>
            {!deleteBlocked && (
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={isDeleting || !deleting}
                onClick={(event) => {
                  event.preventDefault();
                  if (deleting) deleteFlow(deleting._id);
                }}
              >
                {isDeleting && <Loader2 className="size-4 animate-spin" />}
                Delete flow
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <NewFlowDialog
        open={isAdding}
        onOpenChange={setIsAdding}
        source={INSTAGRAM_STARTERS as unknown as StarterSource}
        takenNames={allCanvases.map((canvas) => canvas.name)}
        onCreated={async (canvasId) => {
          await invalidate();
          setIsAdding(false);
          await router.push(`/instagram/${canvasId}`);
        }}
      />
    </>
  );
}
