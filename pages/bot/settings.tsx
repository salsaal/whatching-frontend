"use client";

import {
  ChevronDown,
  Headset,
  ListOrdered,
  OctagonPause,
  ShieldCheck,
  Zap
} from "lucide-react";
import { ReactNode, useMemo, useState } from "react";

import BotLayout from "@/components/bot/BotLayout";
import {
  DEFAULT_HANDOFF_MESSAGE,
  HandoffMessageField
} from "@/components/bot/HandoffMessageField";
import {
  BUILT_IN_OPT_IN_KEYWORDS,
  BUILT_IN_OPT_OUT_KEYWORDS,
  KeywordList,
  normalizeKeyword,
  toExtraKeywords
} from "@/components/bot/KeywordsSection";
import { MasterSwitchCard } from "@/components/bot/MasterSwitchCard";
import { SimpleCard, SimpleRow } from "@/components/bot/SimpleRows";
import {
  SpamProtectionPresets,
  spamPresetLabel
} from "@/components/bot/SpamProtectionPresets";
import { PlansLink } from "@/components/billing/PlansLink";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBotSettings } from "@/hooks/useBotSettings";
import { cn } from "@/lib/utils";

const PAUSED_LABEL = "Paused while the bot is off";

type OpenRow = "handoff" | "menu" | "spam" | "stop" | null;

function EditButton({
  open,
  label = "Edit",
  disabled,
  onClick
}: {
  open: boolean;
  label?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={open ? "default" : "outline"}
      className="h-8"
      disabled={disabled}
      aria-expanded={open}
      onClick={onClick}
    >
      {open ? "Done" : label}
    </Button>
  );
}

function SubList({
  title,
  note,
  children
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
      {children}
    </div>
  );
}

function BotSettingsTab() {
  const { settings, planAllowed, isLoading, isUpdating, updateSettings } =
    useBotSettings();
  const controlsDisabled = isLoading || isUpdating || !planAllowed;
  const [openRow, setOpenRow] = useState<OpenRow>(null);
  const toggle = (row: Exclude<OpenRow, null>) =>
    setOpenRow((current) => (current === row ? null : row));

  // Stop/restart words are checked before menu words, so a menu word that
  // is also one of those never opens the menu.
  const optOutValue = settings?.optOutKeywords;
  const optInValue = settings?.optInKeywords;
  const { optOutWords, optInWords } = useMemo(
    () => ({
      optOutWords: new Set(
        [...BUILT_IN_OPT_OUT_KEYWORDS, ...(optOutValue || [])].map(
          normalizeKeyword
        )
      ),
      optInWords: new Set(
        [...BUILT_IN_OPT_IN_KEYWORDS, ...(optInValue || [])].map(
          normalizeKeyword
        )
      )
    }),
    [optOutValue, optInValue]
  );

  if (isLoading || !settings) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-28 rounded-lg" />
        <Skeleton className="h-56 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
      </div>
    );
  }

  const isBotOn = Boolean(settings.isBotEnabled);
  const menuWords = (settings.greetingKeywords || []).map(normalizeKeyword);
  const isSpamOn = Boolean(settings.spamProtectionEnabled);
  const extraStopWords = toExtraKeywords(
    settings.optOutKeywords || [],
    BUILT_IN_OPT_OUT_KEYWORDS
  );
  const extraRestartWords = toExtraKeywords(
    settings.optInKeywords || [],
    BUILT_IN_OPT_IN_KEYWORDS
  );
  const ownWords = extraStopWords.length + extraRestartWords.length;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <MasterSwitchCard
        title="WhatsApp bot"
        isOn={isBotOn}
        onText="On. It replies to new messages."
        offText="Off. Every message goes to your team."
        confirmTitle="Turn off the bot?"
        confirmDescription="Flows, AI replies and spam protection stop until you turn it back on. Stop words keep working."
        disabled={controlsDisabled}
        onChange={(next) => updateSettings({ isBotEnabled: next })}
      />

      {!planAllowed && (
        <div className="flex items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <Zap className="size-4 shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1">
            Bot settings come with plans that include the chatbot builder.
          </p>
          <Button asChild size="sm" className="h-8 shrink-0">
            <PlansLink>View plans</PlansLink>
          </Button>
        </div>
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
              disabled={!planAllowed}
              onClick={() => toggle("handoff")}
            />
          }
        >
          <HandoffMessageField
            platform="WhatsApp"
            value={settings.handoffMessage}
            disabled={!planAllowed}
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
          pausedLabel={isBotOn ? undefined : PAUSED_LABEL}
          open={openRow === "menu"}
          action={
            <EditButton
              open={openRow === "menu"}
              disabled={!planAllowed}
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
            readOnly={!planAllowed}
            conflictsWith={{
              words: new Set([...optOutWords, ...optInWords]),
              message: (word) =>
                `${word} is also a ${optOutWords.has(word) ? "stop" : "restart"} word, so it won't open the menu.`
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
          pausedLabel={isBotOn ? undefined : PAUSED_LABEL}
          open={isSpamOn && openRow === "spam"}
          action={
            <>
              {isSpamOn && (
                <EditButton
                  open={openRow === "spam"}
                  label="Change"
                  disabled={!planAllowed}
                  onClick={() => toggle("spam")}
                />
              )}
              <Switch
                checked={isSpamOn}
                disabled={controlsDisabled}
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
              When someone sends a lot of messages very fast, AI checks them. If
              it&apos;s spam, the bot stops replying to that person for 24
              hours. Your team can still reply.
            </p>
            <SpamProtectionPresets
              threshold={settings.spamFloodThreshold}
              windowSeconds={settings.spamFloodWindowSeconds}
              disabled={!planAllowed}
              onSave={(patch) => updateSettings(patch)}
            />
          </div>
        </SimpleRow>
      </SimpleCard>

      <SimpleCard>
        <SimpleRow
          icon={OctagonPause}
          title="Stop and restart words"
          summary={
            ownWords
              ? `STOP and START work, plus ${ownWords} of your own`
              : "STOP and START already work"
          }
          open={openRow === "stop"}
          action={
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8"
              aria-expanded={openRow === "stop"}
              onClick={() => toggle("stop")}
            >
              {openRow === "stop" ? "Hide" : "Show"}
              <ChevronDown
                className={cn(
                  "size-4 transition-transform",
                  openRow === "stop" && "rotate-180"
                )}
              />
            </Button>
          }
        >
          <div className="space-y-5">
            <p className="text-xs text-muted-foreground">
              These always work, even while the bot is off.
            </p>
            <SubList
              title="Stop words"
              note="Whoever sends one gets no more broadcasts."
            >
              <KeywordList
                compact
                title="Stop words"
                description=""
                example="NO MORE, DON'T MESSAGE ME"
                list={{
                  value: settings.optOutKeywords || [],
                  builtIns: BUILT_IN_OPT_OUT_KEYWORDS,
                  onSave: (next) => updateSettings({ optOutKeywords: next })
                }}
                readOnly={!planAllowed}
                conflictsWith={{
                  words: optInWords,
                  message: (word) =>
                    `${word} is also a restart word. Keep each word in one list.`
                }}
              />
            </SubList>
            <SubList
              title="Restart words"
              note="Whoever sends one gets broadcasts again."
            >
              <KeywordList
                compact
                title="Restart words"
                description=""
                example="YES PLEASE, RESUME"
                list={{
                  value: settings.optInKeywords || [],
                  builtIns: BUILT_IN_OPT_IN_KEYWORDS,
                  onSave: (next) => updateSettings({ optInKeywords: next })
                }}
                readOnly={!planAllowed}
              />
            </SubList>
          </div>
        </SimpleRow>
      </SimpleCard>
    </div>
  );
}

export default function BotSettingsPage() {
  return (
    <BotLayout activeTab="settings">
      <BotSettingsTab />
    </BotLayout>
  );
}
