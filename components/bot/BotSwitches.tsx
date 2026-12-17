import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Power, Sparkles } from "lucide-react";
import Link from "next/link";
import { ReactNode, useState } from "react";

import { listKnowledgeSources } from "@/client-api/functions/bot";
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
import { Switch } from "@/components/ui/switch";
import { useBotSettings } from "@/hooks/useBotSettings";
import { useLiveFlows } from "@/hooks/useLiveFlows";
import { getAiStatus } from "@/lib/aiStatus";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

// The bot and AI switches each show on two tabs (Flows or AI Assistant, and
// Settings). Both read and save through useBotSettings' one cached copy, so
// flipping one shows on the other tab straight away.

/** One switch in a white card; Instagram's DMs switch uses it too. */
export function SwitchCard({
  icon: Icon,
  title,
  isActive,
  muted,
  line,
  control,
  children
}: {
  icon: typeof Power;
  title: string;
  /** Green icon: this is doing its job right now. */
  isActive: boolean;
  /** Grey card: saved, but nothing runs (the bot is off). */
  muted?: boolean;
  line: ReactNode;
  control: ReactNode;
  /** More rows in the same box, under a line (the Flows tab's numbers). */
  children?: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-lg p-5 shadow-xs",
        muted ? "bg-slate-50" : "bg-white"
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-md",
            isActive
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground"
          )}
        >
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-semibold">{title}</h2>
          {line}
        </div>
        {control}
      </div>
      {children && <div className="mt-4 border-t pt-4">{children}</div>}
    </section>
  );
}

/** The WhatsApp bot's on/off. Turning off asks first; on is immediate. */
export function BotSwitchCard({ children }: { children?: ReactNode } = {}) {
  const { settings, planAllowed, isLoading, isUpdating, updateSettings } =
    useBotSettings();
  const [isConfirmingOff, setIsConfirmingOff] = useState(false);
  const isOn = Boolean(settings?.isBotEnabled);

  return (
    <>
      <SwitchCard
        icon={Power}
        title="WhatsApp bot"
        isActive={isOn}
        line={
          <p className="text-sm text-muted-foreground">
            {!settings
              ? "Checking…"
              : isOn
                ? "On. It replies to new messages."
                : "Off. Every message goes to your team."}
          </p>
        }
        control={
          <Switch
            checked={isOn}
            disabled={!settings || isLoading || isUpdating || !planAllowed}
            aria-label="WhatsApp bot"
            className="h-7 w-12 [&>span]:size-6"
            onCheckedChange={(checked) => {
              if (checked) updateSettings({ isBotEnabled: true });
              else setIsConfirmingOff(true);
            }}
          />
        }
      >
        {children}
      </SwitchCard>
      <AlertDialog open={isConfirmingOff} onOpenChange={setIsConfirmingOff}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn off the bot?</AlertDialogTitle>
            <AlertDialogDescription>
              Flows, AI replies and spam protection stop until you turn it back
              on. Stop words keep working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => updateSettings({ isBotEnabled: false })}
            >
              Turn off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** AI replies on/off, with one line on whether it's answering and why not. */
export function AiRepliesCard() {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const { settings, planAllowed, isLoading, isUpdating, updateSettings } =
    useBotSettings();

  // Same query key as KnowledgeBaseSection, so the list and the status
  // line share one request.
  const { data: sourcesData, isLoading: isSourcesLoading } = useQuery({
    queryKey: ["bot-knowledge-sources", orgId],
    queryFn: listKnowledgeSources,
    enabled: Boolean(orgId)
  });
  const sources = sourcesData?.data?.sources || [];
  // A disabled source isn't used for answers even when it's ready.
  const readyCount = sources.filter(
    (source) => source.status === "ready" && !source.disabledAt
  ).length;
  const isAiEnabled = Boolean(settings?.isAiEnabled);
  // AI only replies inside a live flow, so with nothing live it never runs.
  const {
    isNothingLive,
    isLoading: isLiveLoading,
    isError: isLiveError
  } = useLiveFlows();

  const isBotOff = Boolean(settings) && !settings?.isBotEnabled;
  const isStatusReady =
    Boolean(settings) && !isSourcesLoading && !isLiveLoading;
  const status = getAiStatus({
    isAiOn: isAiEnabled,
    isBotOn: Boolean(settings?.isBotEnabled),
    // When the flows can't be read, don't claim nothing is live.
    isNothingLive: !isLiveError && isNothingLive,
    readyCount
  });

  return (
    <SwitchCard
      icon={Sparkles}
      title="AI replies"
      isActive={isStatusReady && status.tone === "ok"}
      muted={isBotOff}
      line={
        isStatusReady ? (
          <p
            className={cn(
              "flex flex-wrap items-center gap-x-2 text-sm",
              status.tone === "warning"
                ? "text-amber-800"
                : "text-muted-foreground"
            )}
          >
            {status.tone === "warning" && (
              <AlertTriangle className="size-3.5 shrink-0" />
            )}
            <span>{status.text}</span>
            {status.action === "turnOnBot" && (
              <button
                type="button"
                className="cursor-pointer font-medium text-primary hover:underline disabled:cursor-default disabled:opacity-60"
                disabled={isUpdating || !planAllowed}
                onClick={() => updateSettings({ isBotEnabled: true })}
              >
                {isUpdating ? "Turning on…" : "Turn on the bot"}
              </button>
            )}
            {status.link && (
              <Link
                href={status.link.href}
                className="font-medium text-primary hover:underline"
              >
                {status.link.label}
              </Link>
            )}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Checking…</p>
        )
      }
      control={
        <Switch
          checked={isAiEnabled}
          disabled={!settings || isLoading || isUpdating || !planAllowed}
          aria-label="AI replies"
          title={
            isBotOff ? "Saved, but paused while the bot is off" : undefined
          }
          // Bot off: nothing replies, so the switch never shows bright green.
          className={cn(
            "h-7 w-12 [&>span]:size-6",
            isBotOff && "opacity-50 data-[state=checked]:bg-slate-400"
          )}
          onCheckedChange={(checked) =>
            updateSettings({ isAiEnabled: checked })
          }
        />
      }
    />
  );
}
