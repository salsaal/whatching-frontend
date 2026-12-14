"use client";

import { useState } from "react";
import { useRouter } from "next/router";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  Bot,
  Edit3,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Workflow
} from "lucide-react";
import { toast } from "sonner";

import {
  archiveBotCanvas,
  getBotCanvas,
  updateBotCanvas
} from "@/client-api/functions/bot";
import {
  BotCanvasDraftState,
  BotCanvasRecord
} from "@/client-api/types/bot.type";
import { NumberFlowsPanel } from "@/components/bot/NumberFlowsPanel";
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
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/shared/EmptyState";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { CardGridLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { FlowStatusPill } from "@/components/flows/FlowStatusPill";
import { useBotSettings } from "@/hooks/useBotSettings";
import { StartSteps, getStartSteps } from "@/components/bot/StartSteps";
import { BotSwitchCard } from "@/components/bot/BotSwitches";
import { isPublishedCanvas, useLiveFlows } from "@/hooks/useLiveFlows";
import { NewFlowDialog } from "@/components/flows/NewFlowDialog";
import { flowDisplayName, getListFlowPill } from "@/lib/flowBuilder";
import { useOrganizationStore } from "@/stores/organizationStore";
import { formatWhen } from "@/lib/displayFormat";
import BotLayout from "@/components/bot/BotLayout";

const formatDate = (value?: string) => formatWhen(value);

/** Blocks as the editor shows them: follow-up messages live inside the
 * block that sends them, so they aren't counted. */
const countVisibleBlocks = (state?: BotCanvasDraftState | null) =>
  (state?.nodes || []).filter(
    (node) =>
      !node.metadata?.automaticFollowUpTarget &&
      !(node.metadata?.automaticFollowUp && !node.followUp?.enabled) &&
      !node.metadata?.followUpSourceId
  ).length;

function FlowsPageContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const [name, setName] = useState("");
  const [editingCanvas, setEditingCanvas] = useState<BotCanvasRecord | null>(
    null
  );
  const [deleteCanvas, setDeleteCanvas] = useState<BotCanvasRecord | null>(
    null
  );
  // The server's reason when it refuses a delete our own check allowed
  // (for example, a number changed in another tab).
  const [deleteRefusal, setDeleteRefusal] = useState("");

  const queryKey = ["bot-canvases", activeOrganization?._id];
  const {
    canvases,
    defaultCanvas,
    numbers,
    effectiveCanvasFor,
    isNothingLive,
    isLoading,
    isError
  } = useLiveFlows();
  const { settings: botSettings } = useBotSettings();
  // Live means answering on a number. Older servers send no liveOnNumbers;
  // then fall back to our own reading of the numbers.
  const isAnythingLive = canvases.some((canvas) => canvas.liveOnNumbers)
    ? canvases.some((canvas) => (canvas.liveOnNumbers?.length ?? 0) > 0)
    : !isNothingLive && numbers.length > 0;
  const canvasDetailQueries = useQueries({
    queries: canvases.map((canvas) => ({
      queryKey: ["bot-canvas-detail", activeOrganization?._id, canvas._id],
      queryFn: () => getBotCanvas(canvas._id),
      enabled: Boolean(activeOrganization?._id && canvas._id),
      // Fresh each time the list opens, so block counts match the editor.
      refetchOnMount: "always" as const
    }))
  });
  const canvasDetailById = new Map(
    canvases.map((canvas, index) => [
      canvas._id,
      canvasDetailQueries[index]?.data?.data?.canvas
    ])
  );

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey });
  };

  // A flow that's answering on a number, or that new numbers start with, can't
  // be deleted: the number would quietly switch to another flow.
  const deleteAnsweringOn = deleteCanvas
    ? numbers
        .filter(
          (number) => effectiveCanvasFor(number)?._id === deleteCanvas._id
        )
        .map((number) => number.displayPhoneNumber || number.phoneNumberId)
    : [];
  const deleteIsNewNumbersFlow =
    Boolean(deleteCanvas) &&
    defaultCanvas?._id === deleteCanvas?._id &&
    numbers.length >= 2;
  const deleteBlockedReason = deleteAnsweringOn.length
    ? `${flowDisplayName(deleteCanvas?.name)} is answering on ${deleteAnsweringOn.join(", ")}. Choose another flow for ${
        deleteAnsweringOn.length === 1 ? "that number" : "those numbers"
      } first, under "Flow on each number".`
    : deleteIsNewNumbersFlow
      ? `New numbers start with ${flowDisplayName(deleteCanvas?.name)}. Choose another flow under "New numbers start with" first.`
      : "";

  const handleError = (error: AxiosError<{ message?: string }>) => {
    toast.error(error.response?.data?.message || "Flow action failed.");
  };

  const [isNewFlowOpen, setIsNewFlowOpen] = useState(false);
  const openFlow = async (canvasId: string) => {
    toast.success("Flow created.");
    await invalidate();
    setIsNewFlowOpen(false);
    router.push(`/bot/flows/${canvasId}`);
  };

  const { mutate: renameCanvasMutate, isPending: isRenaming } = useMutation({
    mutationFn: updateBotCanvas,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Flow renamed.");
      setEditingCanvas(null);
      await invalidate();
    },
    onError: handleError
  });

  const { mutate: archiveCanvasMutate, isPending: isDeleting } = useMutation({
    mutationFn: archiveBotCanvas,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Flow deleted.");
      setDeleteCanvas(null);
      await invalidate();
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      const status = error.response?.status;
      const message = error.response?.data?.message;
      if ((status === 400 || status === 409) && message) {
        setDeleteRefusal(message);
        void invalidate();
        return;
      }
      handleError(error);
    }
  });
  return (
    <>
      <div className="space-y-6">
        <BotSwitchCard />

        <section className="rounded-lg bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <p className="text-sm text-muted-foreground">
              Build flows, then choose which one answers on each WhatsApp
              number.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="cursor-pointer"
                onClick={() => setIsNewFlowOpen(true)}
              >
                <Plus className="size-4" />
                Add flow
              </Button>
            </div>
          </div>
        </section>

        {!isLoading && !isError && !isAnythingLive && (
          <StartSteps
            steps={getStartSteps({
              hasFlow: canvases.length > 0,
              hasNumber: numbers.length > 0,
              isLive: false,
              isAiOn: Boolean(botSettings?.isAiEnabled)
            })}
          />
        )}

        {isError && (
          <QueryErrorState message="Flows could not be loaded for this workspace." />
        )}

        {!isLoading && !isError && canvases.length > 0 && <NumberFlowsPanel />}

        <section className="grid gap-4 lg:grid-cols-3">
          {isLoading ? (
            <div className="lg:col-span-3">
              <CardGridLoadingSkeleton count={6} />
            </div>
          ) : canvases.length ? (
            canvases.map((canvas) => {
              const hasPublishedVersion = isPublishedCanvas(canvas);
              // Same rule as the number dropdowns: a number's own flow,
              // else the default.
              const answeringOn = numbers
                .filter(
                  (number) => effectiveCanvasFor(number)?._id === canvas._id
                )
                .map(
                  (number) => number.displayPhoneNumber || number.phoneNumberId
                );
              // The server's live rule (the editor's); older servers: the
              // numbers it answers on once published.
              const liveNumbers = canvas.liveOnNumbers
                ? canvas.liveOnNumbers.map(
                    (number) =>
                      number.displayPhoneNumber || number.verifiedName || ""
                  )
                : hasPublishedVersion
                  ? answeringOn
                  : [];
              const pill = getListFlowPill({
                botEnabled: botSettings?.isBotEnabled ?? true,
                liveNumbers: liveNumbers.filter(Boolean)
              });
              const isNewNumbersFlow =
                defaultCanvas?._id === canvas._id && numbers.length >= 2;
              const detail = canvasDetailById.get(canvas._id);
              // The blocks the client sees in the editor: the draft's,
              // without the follow-up messages kept inside other blocks.
              const nodeCount = countVisibleBlocks(
                detail?.draftState ??
                  canvas.draftState ??
                  detail?.publishedState ??
                  canvas.publishedState
              );
              return (
                <Card
                  key={canvas._id}
                  className="h-full rounded-lg transition hover:border-primary/40 hover:shadow-md py-0"
                >
                  {/* Equal-height cards, actions pinned to the bottom, so the
                      Edit rows line up across the grid. */}
                  <CardContent className="flex h-full flex-col gap-4 p-5">
                    <div className="min-w-0">
                      <div className="flex items-start gap-2">
                        <Bot className="mt-1.5 size-4 shrink-0 text-primary" />
                        <h2
                          className="line-clamp-2 break-words font-heading text-xl font-semibold"
                          title={flowDisplayName(canvas.name)}
                        >
                          {flowDisplayName(canvas.name)}
                        </h2>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-muted-foreground">
                          Updated {formatDate(canvas.updatedAt)}
                        </p>
                        <FlowStatusPill
                          tone={pill.tone}
                          label={pill.label}
                          title={pill.title}
                        />
                      </div>
                    </div>

                    <div className="space-y-1 text-sm">
                      {isNewNumbersFlow && (
                        <p className="text-muted-foreground">
                          New numbers start with this flow
                        </p>
                      )}
                      {!hasPublishedVersion && (
                        <p className="text-xs text-muted-foreground">
                          Open it and click Activate to start using it
                        </p>
                      )}
                      <p className="text-muted-foreground">
                        {nodeCount} block{nodeCount === 1 ? "" : "s"}
                      </p>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        className="cursor-pointer"
                        onClick={() => router.push(`/bot/flows/${canvas._id}`)}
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
                          aria-label={`Rename ${flowDisplayName(canvas.name)}`}
                          title="Rename"
                          onClick={() => {
                            setEditingCanvas(canvas);
                            setName(flowDisplayName(canvas.name));
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="cursor-pointer text-muted-foreground hover:text-destructive"
                          aria-label={`Delete ${flowDisplayName(canvas.name)}`}
                          title="Delete"
                          onClick={() => setDeleteCanvas(canvas)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          ) : (
            <Card className="rounded-lg lg:col-span-3">
              <EmptyState
                icon={Workflow}
                title="No flows yet"
                description="Create your first flow: the messages and buttons customers get on WhatsApp."
                action={
                  <Button
                    className="cursor-pointer"
                    onClick={() => setIsNewFlowOpen(true)}
                  >
                    <Plus className="size-4" />
                    Add flow
                  </Button>
                }
              />
            </Card>
          )}
        </section>
      </div>

      <Dialog
        open={Boolean(editingCanvas)}
        onOpenChange={() => setEditingCanvas(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename flow</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="flow-name">Flow name</Label>
            <Input
              id="flow-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Main support flow"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="cursor-pointer"
              onClick={() => setEditingCanvas(null)}
            >
              Cancel
            </Button>
            <Button
              className="cursor-pointer"
              disabled={!editingCanvas || !name.trim() || isRenaming}
              onClick={() => {
                if (!editingCanvas) return;
                renameCanvasMutate({
                  canvasId: editingCanvas._id,
                  name: name.trim()
                });
              }}
            >
              {isRenaming && <Loader2 className="mr-2 size-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteCanvas)}
        onOpenChange={() => {
          setDeleteCanvas(null);
          setDeleteRefusal("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete flow?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteBlockedReason ||
                deleteRefusal ||
                `This deletes “${flowDisplayName(deleteCanvas?.name)}”. You can't undo this.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={
                isDeleting ||
                !deleteCanvas ||
                !!deleteBlockedReason ||
                !!deleteRefusal
              }
              onClick={(event) => {
                event.preventDefault();
                if (deleteCanvas) archiveCanvasMutate(deleteCanvas._id);
              }}
            >
              {isDeleting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Delete flow
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <NewFlowDialog
        open={isNewFlowOpen}
        onOpenChange={setIsNewFlowOpen}
        onCreated={openFlow}
        takenNames={canvases.map((canvas) => canvas.name)}
      />
    </>
  );
}

export default function BotFlowsPage() {
  return (
    <BotLayout activeTab="flows">
      <FlowsPageContent />
    </BotLayout>
  );
}
