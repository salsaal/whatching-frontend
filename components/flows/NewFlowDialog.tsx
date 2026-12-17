import { useMutation, useQuery } from "@tanstack/react-query";
import { CornerDownRight, FilePlus2, LayoutList, Loader2 } from "lucide-react";
import { useState } from "react";
import {
  createBotCanvasFromStarter,
  getApiErrorMessage,
  listBotCanvasStarters
} from "@/client-api/functions/bot";
import type { BotCanvasStarter } from "@/client-api/types/bot.type";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { newFlowName, starterOutline } from "@/lib/flowBuilder";
import { cn } from "@/lib/utils";

export const BOT_CANVAS_STARTERS_KEY = ["bot-canvas-starters"];

type Starter = Pick<BotCanvasStarter, "id" | "name" | "description"> & {
  state: unknown;
};
type Outline = { first: string; options: string[] } | null;

/** Where the ways to start come from: the bot's by default, or Instagram's. */
export type StarterSource<T extends Starter = Starter> = {
  key: unknown[];
  list: () => Promise<T[]>;
  create: (args: { name?: string; starter: T }) => Promise<string>;
  outline: (starter: T) => Outline;
};

const BOT_STARTERS: StarterSource<BotCanvasStarter> = {
  key: BOT_CANVAS_STARTERS_KEY,
  list: listBotCanvasStarters,
  create: createBotCanvasFromStarter,
  outline: starterOutline
};

// Starter template first, Blank second, whatever order the server sends.
const ORDER = ["starter", "blank"];
const orderOf = (starter: Starter) => {
  const index = ORDER.indexOf(starter.id);
  return index === -1 ? ORDER.length : index;
};

/**
 * "Add flow": Starter template or Blank (the owner wanted two choices, not
 * a gallery). The flow is created with the choice's blocks, then opened.
 */
export function NewFlowDialog({
  open,
  onOpenChange,
  onCreated,
  takenNames = [],
  source = BOT_STARTERS as unknown as StarterSource
}: {
  /** Instagram passes its own; WhatsApp uses the bot's. */
  source?: StarterSource;
  open: boolean;
  /** The flows' names now, so the new one gets a name of its own. */
  takenNames?: string[];
  onOpenChange: (open: boolean) => void;
  onCreated: (canvasId: string) => void | Promise<void>;
}) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const startersQuery = useQuery({
    queryKey: source.key,
    queryFn: source.list,
    enabled: open,
    staleTime: 10 * 60 * 1000,
    meta: { showToast: false }
  });
  const create = useMutation({
    mutationFn: source.create,
    meta: { showToast: false },
    onSuccess: (canvasId) => onCreated(canvasId)
  });

  const starters = [...(startersQuery.data || [])].sort(
    (a, b) => orderOf(a) - orderOf(b)
  );
  const choose = (starter: Starter) => {
    setChosenId(starter.id);
    create.mutate({ starter, name: newFlowName(starter.id, takenNames) });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (create.isPending) return;
        if (!next) create.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Start a new flow</DialogTitle>
          <DialogDescription>
            You can change everything once it&apos;s open.
          </DialogDescription>
        </DialogHeader>

        {startersQuery.isPending ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-48 rounded-lg" />
            <Skeleton className="h-48 rounded-lg" />
          </div>
        ) : startersQuery.isError || !starters.length ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm">
            <p className="text-muted-foreground">
              {startersQuery.isError
                ? getApiErrorMessage(
                    startersQuery.error,
                    "Couldn't load the ways to start."
                  )
                : "Couldn't load the ways to start."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 cursor-pointer"
              onClick={() => void startersQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {starters.map((starter) => {
              const isBlank = starter.id === "blank";
              const outline = isBlank ? null : source.outline(starter);
              const isCreating = create.isPending && chosenId === starter.id;
              return (
                <button
                  key={starter.id}
                  type="button"
                  disabled={create.isPending}
                  onClick={() => choose(starter)}
                  className={cn(
                    "group flex cursor-pointer flex-col rounded-lg border bg-white p-4 text-left transition-colors hover:border-primary hover:bg-primary/[0.03] focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none disabled:cursor-default disabled:opacity-60",
                    isCreating && "border-primary opacity-100"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                      {isBlank ? (
                        <FilePlus2 className="size-4" />
                      ) : (
                        <LayoutList className="size-4" />
                      )}
                    </span>
                    <span className="font-medium">{starter.name}</span>
                    {isCreating && (
                      <Loader2 className="ml-auto size-4 animate-spin text-primary" />
                    )}
                  </span>
                  <span className="mt-2 text-sm text-muted-foreground">
                    {starter.description}
                  </span>
                  {outline && (
                    <span className="mt-3 block rounded-md bg-muted/50 p-3 text-xs">
                      <span className="font-medium">{outline.first}</span>
                      {outline.options.map((option) => (
                        <span
                          key={option}
                          className="mt-1 flex items-center gap-1.5 text-muted-foreground"
                        >
                          <CornerDownRight className="size-3 shrink-0" />
                          {option}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {create.isError && (
          <p className="text-sm text-destructive" role="alert">
            {getApiErrorMessage(
              create.error,
              "The flow wasn't created. Please try again."
            )}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
