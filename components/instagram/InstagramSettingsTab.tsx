import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  AlertTriangle,
  BookOpen,
  Headset,
  ListOrdered,
  OctagonPause,
  ShieldCheck,
  Sparkles,
  Unlink
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { listKnowledgeSources } from "@/client-api/functions/bot";
import {
  getInstagramAutomationSettings,
  updateInstagramAutomationSettings
} from "@/client-api/functions/instagram";
import { InstagramCanvasRecord } from "@/client-api/types/instagram.type";
import { SwitchCard } from "@/components/bot/BotSwitches";
import {
  DEFAULT_HANDOFF_MESSAGE,
  HandoffMessageField
} from "@/components/bot/HandoffMessageField";
import {
  BUILT_IN_OPT_IN_KEYWORDS,
  BUILT_IN_OPT_OUT_KEYWORDS,
  KeywordList,
  normalizeKeyword
} from "@/components/bot/KeywordsSection";
import { KnowledgeTestButton } from "@/components/bot/KnowledgeTestDialog";
import { SimpleCard, SimpleRow } from "@/components/bot/SimpleRows";
import {
  SpamProtectionPresets,
  spamPresetLabel
} from "@/components/bot/SpamProtectionPresets";
import { InstagramDmsSwitchCard } from "@/components/instagram/InstagramDmsSwitchCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import {
  answeringInstagramFlow,
  getInstagramAiStatus,
  knowledgeSummary,
  STOP_START_TEXT
} from "@/lib/instagram";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const PAUSED_LABEL = "Paused while Instagram DMs are off";

type OpenRow = "handoff" | "menu" | "spam" | null;

// The words that win over menu words: STOP and START always apply on
// Instagram (there's no list to edit, owner 8 Dec).
const STOP_WORDS = new Set(BUILT_IN_OPT_OUT_KEYWORDS.map(normalizeKeyword));
const START_WORDS = new Set(BUILT_IN_OPT_IN_KEYWORDS.map(normalizeKeyword));

function EditButton({
  open,
  label = "Edit",
  onClick
}: {
  open: boolean;
  label?: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={open ? "default" : "outline"}
      className="h-8"
      aria-expanded={open}
      onClick={onClick}
    >
      {open ? "Done" : label}
    </Button>
  );
}

/**
 * Instagram's Settings, laid out like Bot → Settings: the DMs and AI switch
 * boxes, then short rows. The DMs switch covers DMs only; comment replies
 * have their own on/off (8 Dec).
 */
export function InstagramSettingsTab({
  username,
  canvases,
  onDisconnect
}: {
  username?: string | null;
  canvases: InstagramCanvasRecord[];
  onDisconnect: () => void;
}) {
  const orgId = useOrganizationStore((state) => state.activeOrganization?._id);
  const queryClient = useQueryClient();
  const queryKey = ["instagram-automation-settings", orgId];
  const [openRow, setOpenRow] = useState<OpenRow>(null);
  const toggle = (row: Exclude<OpenRow, null>) =>
    setOpenRow((current) => (current === row ? null : row));

  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: getInstagramAutomationSettings,
    enabled: Boolean(orgId)
  });

  // Knowledge is per workspace and lives with the bot (flows:manage). Same
  // key as the bot's AI page, so they share one request; no access = no row.
  const { can } = useCurrentMembership();
  const canSeeKnowledge = can("flows:manage");
  const sourcesQuery = useQuery({
    queryKey: ["bot-knowledge-sources", orgId],
    queryFn: listKnowledgeSources,
    enabled: Boolean(orgId) && canSeeKnowledge,
    retry: (count, error) =>
      (error as AxiosError)?.response?.status !== 403 && count < 2
  });
  const isKnowledgeHidden =
    !canSeeKnowledge ||
    (sourcesQuery.error as AxiosError | null)?.response?.status === 403;
  const readyCount = sourcesQuery.data
    ? (sourcesQuery.data.data?.sources || []).filter(
        (source) => source.status === "ready" && !source.disabledAt
      ).length
    : null;

  const { mutate: updateSettings, isPending: isUpdating } = useMutation({
    mutationFn: updateInstagramAutomationSettings,
    meta: { showToast: false },
    onSuccess: (response) => {
      queryClient.setQueryData(queryKey, response);
      void queryClient.invalidateQueries({ queryKey: ["instagram-overview"] });
    },
    onError: () => toast.error("Couldn't update that setting. Try again.")
  });

  const settings = data?.data?.settings;

  if (isLoading || !settings) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-24 rounded-lg" />
        <Skeleton className="h-24 rounded-lg" />
        <Skeleton className="h-48 rounded-lg" />
      </div>
    );
  }

  const isOn = Boolean(settings.isAutomationEnabled);
  const pausedLabel = isOn ? undefined : PAUSED_LABEL;
  const isAiOn = Boolean(settings.isAiEnabled);
  const isSpamOn = Boolean(settings.spamProtectionEnabled);
  const menuWords = (settings.greetingKeywords || []).map(normalizeKeyword);
  const aiStatus = getInstagramAiStatus({
    isAiOn,
    isDmsOn: isOn,
    hasAnsweringFlow: Boolean(answeringInstagramFlow(canvases)),
    readyCount: isKnowledgeHidden || sourcesQuery.isLoading ? null : readyCount
  });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <InstagramDmsSwitchCard username={username} showFlowPicker={false} />

      <SwitchCard
        icon={Sparkles}
        title="AI replies"
        isActive={aiStatus.tone === "ok"}
        muted={!isOn}
        line={
          <p
            className={cn(
              "flex flex-wrap items-center gap-x-2 text-sm",
              aiStatus.tone === "warning"
                ? "text-amber-800"
                : "text-muted-foreground"
            )}
          >
            {aiStatus.tone === "warning" && (
              <AlertTriangle className="size-3.5 shrink-0" />
            )}
            <span>{aiStatus.text}</span>
            {aiStatus.action === "turnOnDms" && (
              <button
                type="button"
                className="cursor-pointer font-medium text-primary hover:underline disabled:cursor-default disabled:opacity-60"
                disabled={isUpdating}
                onClick={() => updateSettings({ isAutomationEnabled: true })}
              >
                {isUpdating ? "Turning on…" : "Turn on Instagram DMs"}
              </button>
            )}
            {aiStatus.link && (
              <Link
                href={aiStatus.link.href}
                className="font-medium text-primary hover:underline"
              >
                {aiStatus.link.label}
              </Link>
            )}
          </p>
        }
        control={
          <Switch
            checked={isAiOn}
            disabled={isUpdating}
            aria-label="AI replies"
            title={
              isOn ? undefined : "Saved, but paused while Instagram DMs are off"
            }
            className={cn(
              "h-7 w-12 [&>span]:size-6",
              !isOn && "opacity-50 data-[state=checked]:bg-slate-400"
            )}
            onCheckedChange={(checked) =>
              updateSettings({ isAiEnabled: checked })
            }
          />
        }
      />

      {!isKnowledgeHidden && (
        <SimpleCard>
          <SimpleRow
            icon={BookOpen}
            title="What the AI knows"
            summary={
              readyCount === null ? "Checking…" : knowledgeSummary(readyCount)
            }
            summaryTone={readyCount === 0 && isAiOn ? "warning" : undefined}
            action={
              <>
                {Boolean(readyCount) && (
                  <span className="hidden sm:inline-flex">
                    <KnowledgeTestButton label="Try a question" />
                  </span>
                )}
                <Button asChild size="sm" variant="outline" className="h-8">
                  <Link href="/bot/ai#knowledge">
                    {readyCount ? "Manage" : "Add"}
                  </Link>
                </Button>
              </>
            }
          />
        </SimpleCard>
      )}

      <SimpleCard>
        <SimpleRow
          icon={Headset}
          title="When a chat goes to your team"
          summary={
            <>
              &ldquo;{settings.handoffMessage || DEFAULT_HANDOFF_MESSAGE}&rdquo;
            </>
          }
          open={openRow === "handoff"}
          action={
            <EditButton
              open={openRow === "handoff"}
              onClick={() => toggle("handoff")}
            />
          }
        >
          <HandoffMessageField
            platform="Instagram"
            value={settings.handoffMessage}
            onSave={(next) => updateSettings({ handoffMessage: next })}
          />
        </SimpleRow>

        <SimpleRow
          icon={ListOrdered}
          title="Words that open the menu"
          summary={
            menuWords.length
              ? menuWords.join(", ")
              : "None. No word opens the menu."
          }
          summaryTone={menuWords.length ? undefined : "warning"}
          pausedLabel={pausedLabel}
          open={openRow === "menu"}
          action={
            <EditButton
              open={openRow === "menu"}
              onClick={() => toggle("menu")}
            />
          }
        >
          <KeywordList
            compact
            title="Words that open the menu"
            description=""
            example="HI, HELLO, MENU"
            list={{
              value: settings.greetingKeywords || [],
              onSave: (next) => updateSettings({ greetingKeywords: next })
            }}
            conflictsWith={{
              words: new Set([...STOP_WORDS, ...START_WORDS]),
              message: (word) =>
                `${word} is also a ${STOP_WORDS.has(word) ? "stop" : "restart"} word, so it won't open the menu.`
            }}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            The whole message has to be the word. Capitals don&apos;t matter.
          </p>
        </SimpleRow>

        <SimpleRow
          icon={ShieldCheck}
          title="Spam protection"
          summary={
            isSpamOn
              ? `On · ${spamPresetLabel(
                  settings.spamFloodThreshold,
                  settings.spamFloodWindowSeconds
                )}`
              : "Off"
          }
          pausedLabel={pausedLabel}
          open={isSpamOn && openRow === "spam"}
          action={
            <>
              {isSpamOn && (
                <EditButton
                  open={openRow === "spam"}
                  label="Change"
                  onClick={() => toggle("spam")}
                />
              )}
              <Switch
                checked={isSpamOn}
                disabled={isUpdating}
                aria-label="Spam protection"
                onCheckedChange={(checked) =>
                  updateSettings({ spamProtectionEnabled: checked })
                }
              />
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              When someone sends a lot of DMs very fast, AI checks them. If
              it&apos;s spam, nothing replies to that person for 24 hours. Your
              team can still reply.
            </p>
            <SpamProtectionPresets
              threshold={settings.spamFloodThreshold}
              windowSeconds={settings.spamFloodWindowSeconds}
              onSave={(patch) => updateSettings(patch)}
            />
          </div>
        </SimpleRow>

        <SimpleRow
          icon={OctagonPause}
          title="Stop and restart words"
          summary={STOP_START_TEXT}
        />
      </SimpleCard>

      <SimpleCard>
        <SimpleRow
          icon={Unlink}
          title="Disconnect Instagram"
          summary="Nothing replies on Instagram until you connect again."
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-destructive hover:text-destructive"
              onClick={onDisconnect}
            >
              Disconnect
            </Button>
          }
        />
      </SimpleCard>
    </div>
  );
}
