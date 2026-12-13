"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { listKnowledgeSources } from "@/client-api/functions/bot";
import { AiUsageCard } from "@/components/bot/AiUsageCard";
import BotLayout from "@/components/bot/BotLayout";
import { KnowledgeTestButton } from "@/components/bot/KnowledgeTestDialog";
import { KnowledgeBaseSection } from "@/components/settings/KnowledgeBaseSection";
import { Switch } from "@/components/ui/switch";
import { useBotSettings } from "@/hooks/useBotSettings";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { useLiveFlows } from "@/hooks/useLiveFlows";
import { getAiStatus } from "@/lib/aiStatus";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

function BotAiTab() {
  const { isOwner } = useCurrentMembership();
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

  // The page renders behind the permission gate, after the browser's own
  // #hash jump has already happened -- so jump to #knowledge / #usage here.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);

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
    <div className="mx-auto max-w-4xl space-y-4">
      <section
        className={cn(
          "rounded-lg p-5 shadow-xs",
          isBotOff ? "bg-slate-50" : "bg-white"
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-md",
              status.tone === "ok"
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
            )}
          >
            <Sparkles className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-base font-semibold">AI replies</h2>
            {isStatusReady ? (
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
            )}
          </div>
          <Switch
            checked={isAiEnabled}
            disabled={isLoading || isUpdating || !planAllowed}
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
        </div>
      </section>

      <section
        id="knowledge"
        className="scroll-mt-24 rounded-lg bg-white p-5 shadow-xs"
      >
        <KnowledgeBaseSection
          title="What the AI knows"
          description="The AI only answers from what you add here."
          headerActions={<KnowledgeTestButton label="Try a question" />}
        />
      </section>

      {isOwner && <AiUsageCard />}
    </div>
  );
}

export default function BotAiPage() {
  return (
    <BotLayout activeTab="ai">
      <BotAiTab />
    </BotLayout>
  );
}
