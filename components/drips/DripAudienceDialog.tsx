import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, Info, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  addDripContacts,
  previewDripAudience,
  startDrip
} from "@/client-api/functions/drips";
import { BroadcastAudience } from "@/client-api/types/broadcasts.type";
import { Drip, DripAudiencePreview } from "@/client-api/types/drips.type";
import {
  AudiencePicker,
  EMPTY_AUDIENCE,
  useAudienceSources
} from "@/components/broadcasts/AudiencePicker";
import {
  buildScheduledLocal,
  DEFAULT_SCHEDULE,
  ScheduleFields,
  scheduleProblem,
  ScheduleValue
} from "@/components/broadcasts/ScheduleFields";
import { rememberDrip } from "@/components/drips/dripCache";
import {
  ContactLimitNotice,
  useContactLimitStopped
} from "@/components/contacts/ContactLimitNotice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { formatCount, formatWhen } from "@/lib/displayFormat";
import {
  describeWait,
  dripErrorMessage,
  dripExitText,
  isAutomaticDrip,
  isOfferCategory,
  isTagDrip,
  sendHoursWords,
  spanWords,
  timeZoneWords
} from "@/lib/drips";
import {
  isContactLimitError,
  showsContactLimitNotice
} from "@/lib/contactLimit";
import { hasAudienceSelection, warningText } from "@/lib/broadcastAudience";
import { getLeadFormsOverview } from "@/client-api/functions/leadForms";
import { leadDripRule } from "@/lib/leadForms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const people = (count: number) =>
  `${formatCount(count)} ${count === 1 ? "person" : "people"}`;

/** The preview lines, leaving out the ones that are 0. */
export const previewLines = (preview: DripAudiencePreview) =>
  [
    preview.stoppedOffers > 0 &&
      `${people(preview.stoppedOffers)} asked not to get offers, so they're left out.`,
    preview.usNumbers > 0 &&
      `${people(preview.usNumbers)} ${preview.usNumbers === 1 ? "has a US number" : "have US numbers"}. WhatsApp doesn't deliver offers to US numbers, so they're left out.`,
    preview.cantMessage > 0 &&
      `${people(preview.cantMessage)} can't be messaged (they opted out, have no WhatsApp number, or aren't on your broadcast list).`
  ].filter(Boolean) as string[];

/** The business name in the consent line. */
const useBusinessName = () =>
  useOrganizationStore((state) => state.activeOrganization?.name) || "us";

/** What each person gets: the messages and their waits, and what ends it. */
export function DripReviewSummary({ drip }: { drip: Drip }) {
  const steps = drip.steps;
  const total = steps.reduce((sum, step) => sum + step.delayMinutes, 0);
  const exit = dripExitText({
    onReply: drip.onReply,
    stopTags: drip.stopTags || [],
    stopOnOrder: Boolean(drip.stopOnOrder),
    hasOffer: steps.some((step) => isOfferCategory(step.templateCategory))
  });
  return (
    <div className="space-y-2 rounded-lg border bg-white p-4 text-sm">
      <p className="font-medium">
        {steps.length} messages {spanWords(total)} ·{" "}
        {sendHoursWords(drip.sendWindow)}
      </p>
      <ol className="space-y-0.5 text-muted-foreground">
        {steps.map((step, index) => (
          <li key={step.step}>
            Message {index + 1}:{" "}
            {index === 0
              ? step.delayMinutes > 0
                ? `${describeWait(step.delayMinutes)} after they join`
                : "right away"
              : `${describeWait(step.delayMinutes)} later`}
          </li>
        ))}
      </ol>
      {exit.map((line) => (
        <p key={line} className="text-xs text-muted-foreground">
          {line}
        </p>
      ))}
    </div>
  );
}

type DialogProps = {
  drip: Drip;
  mode: "start" | "add";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: (drip: Drip) => void;
  /** Who's chosen when it opens, e.g. Contacts' filter ("Use these"). */
  initialAudience?: BroadcastAudience;
};

/**
 * Who joins a drip: the broadcast audience picker with a live count, then
 * (to start) the consent tick and Start now or Schedule. "add" puts more
 * people into a drip that has already started. A drip that starts from a
 * tag, an ad, a first message or an order has no audience to choose: see
 * StartAutomaticDripDialog.
 */
export function DripAudienceDialog(props: DialogProps) {
  return props.mode === "start" && isAutomaticDrip(props.drip) ? (
    <StartAutomaticDripDialog {...props} />
  ) : (
    <AudienceDialog {...props} />
  );
}

function AudienceDialog({
  drip,
  mode,
  open,
  onOpenChange,
  onDone,
  initialAudience
}: DialogProps) {
  const queryClient = useQueryClient();
  const business = useBusinessName();
  const [audience, setAudience] = useState<BroadcastAudience>(
    initialAudience || EMPTY_AUDIENCE
  );
  const initialRef = useRef(initialAudience);
  initialRef.current = initialAudience;
  const [consent, setConsent] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleValue>(DEFAULT_SCHEDULE);
  const [error, setError] = useState("");
  const contactLimitStatus = useOrganizationStore(
    (state) => state.activeOrganization?.contactLimitStatus
  );
  const contactLimitStopped = useContactLimitStopped();
  const [limitRefused, setLimitRefused] = useState(false);
  const [showLeftOut, setShowLeftOut] = useState(false);
  const sources = useAudienceSources(audience, open);
  const timezone = drip.sendWindow?.timezone || "Asia/Kolkata";

  // Each opening starts fresh.
  useEffect(() => {
    if (!open) return;
    setAudience(initialRef.current || EMPTY_AUDIENCE);
    setConsent(false);
    setSchedule(DEFAULT_SCHEDULE);
    setError("");
    setLimitRefused(false);
    setShowLeftOut(false);
  }, [open]);

  const [debounced, setDebounced] = useState(audience);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(audience), 400);
    return () => clearTimeout(timer);
  }, [audience]);
  const isReady = hasAudienceSelection(audience);
  const {
    data: preview,
    isFetching,
    isError: isPreviewError
  } = useQuery({
    queryKey: ["drip-audience-preview", drip.id, debounced],
    queryFn: () =>
      previewDripAudience({ dripId: drip.id, audience: debounced }),
    enabled: open && hasAudienceSelection(debounced),
    placeholderData: (previous) => previous
  });
  const shown = isReady ? preview : undefined;
  const warnings = (shown?.warnings || []).map(warningText).filter(Boolean);

  const { mutate: submit, isPending } = useMutation({
    mutationFn: async () => {
      if (mode === "add") {
        return {
          drip: await addDripContacts({ dripId: drip.id, audience }),
          startAt: null as string | null
        };
      }
      return startDrip({
        dripId: drip.id,
        payload: {
          audience,
          consentConfirmed: true,
          ...(schedule.mode === "schedule"
            ? { scheduledLocal: buildScheduledLocal(schedule), timezone }
            : {})
        }
      });
    },
    meta: { showToast: false },
    onSuccess: ({ drip: saved, startAt }) => {
      rememberDrip(queryClient, saved);
      queryClient.invalidateQueries({ queryKey: ["drip-contacts", saved.id] });
      if (mode === "add") {
        toast.success(
          "People are being added. The numbers fill in over a few seconds."
        );
      } else if (schedule.mode === "schedule" && startAt) {
        toast.success(`Drip scheduled. People join ${formatWhen(startAt)}.`);
      } else {
        toast.success(
          "Drip started. People are joining now, so the numbers fill in over a few seconds."
        );
      }
      onOpenChange(false);
      onDone?.(saved);
    },
    onError: (failure) => {
      setError(
        dripErrorMessage(failure, "That didn't work. Please try again.")
      );
      setLimitRefused(isContactLimitError(failure));
    }
  });

  const notReadyText =
    audience.mode === "filter"
      ? "Choose at least one filter, or add everyone."
      : "Choose who should join.";
  const problem = !isReady
    ? notReadyText
    : shown && shown.willJoin === 0
      ? "Nobody here can join this drip."
      : !consent
        ? "Tick the box to confirm these people agreed."
        : mode === "start"
          ? scheduleProblem(schedule)
          : "";
  const leftOut = shown ? previewLines(shown) : [];
  const leftOutCount = shown
    ? shown.stoppedOffers + shown.usNumbers + shown.cantMessage
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:rounded-none">
        <DialogHeader className="shrink-0 border-b px-5 pt-5 pb-4 text-left">
          <DialogTitle>
            {mode === "start" ? "Review and start" : "Add people to this drip"}
          </DialogTitle>
          <DialogDescription>
            {mode === "start"
              ? `${drip.name}: check who gets it and what they get, then start.`
              : "New people start from message 1. Anyone who is or has been in this drip is skipped."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <section className="space-y-3">
            {mode === "start" && (
              <h3 className="text-sm font-semibold">1. Who gets it</h3>
            )}
            <AudiencePicker
              audience={audience}
              onChange={setAudience}
              sources={sources}
              count={shown?.willJoin}
            />

            <div className="flex items-start gap-3 rounded-lg border bg-white p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Users className="size-5" />
              </span>
              <div className="min-w-0 space-y-1 text-sm">
                {!isReady ? (
                  <p className="text-muted-foreground">{notReadyText}</p>
                ) : isPreviewError && !shown ? (
                  <p className="text-muted-foreground">
                    The count couldn&apos;t be loaded. You can still continue.
                  </p>
                ) : !shown ? (
                  <p>Counting people…</p>
                ) : (
                  <>
                    <p>
                      <span className="font-heading text-lg font-semibold">
                        {formatCount(shown.willJoin)}
                      </span>{" "}
                      {shown.willJoin === 1 ? "person" : "people"} will join
                      this drip.
                      {isFetching && (
                        <span className="text-muted-foreground">
                          {" "}
                          (updating…)
                        </span>
                      )}
                    </p>
                    {leftOut.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={showLeftOut}
                        onClick={() => setShowLeftOut((value) => !value)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        {formatCount(leftOutCount)} left out, why?
                        <ChevronDown
                          className={cn(
                            "size-3.5 transition",
                            showLeftOut && "rotate-180"
                          )}
                        />
                      </button>
                    )}
                    {showLeftOut &&
                      leftOut.map((line) => (
                        <p key={line} className="text-xs text-muted-foreground">
                          {line}
                        </p>
                      ))}
                  </>
                )}
              </div>
            </div>

            {warnings.map((warning) => (
              <p
                key={warning}
                className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                {warning}
              </p>
            ))}
          </section>

          {mode === "start" && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">2. What they get</h3>
              <DripReviewSummary drip={drip} />
            </section>
          )}

          <section className="space-y-3">
            {mode === "start" && (
              <h3 className="text-sm font-semibold">3. Permission</h3>
            )}
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 text-sm">
              <Checkbox
                checked={consent}
                onCheckedChange={(value) => setConsent(value === true)}
                className="mt-0.5"
              />
              <span>
                These people agreed to get WhatsApp messages from {business}
              </span>
            </label>
          </section>

          {mode === "start" && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">4. When to start</h3>
              <ScheduleFields
                value={schedule}
                onChange={setSchedule}
                timezone={timezone}
                nowLabel="Start now"
              />
              <p className="flex gap-1.5 text-xs text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Times are {timeZoneWords(timezone)}. Messages still only go out
                within the drip&apos;s sending hours.
              </p>
            </section>
          )}

          {/* Over the contact limit: say why, with Make room. */}
          {showsContactLimitNotice(limitRefused, contactLimitStatus) && (
            <ContactLimitNotice message={limitRefused ? error : null} />
          )}
          {error && !limitRefused && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t bg-white px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{problem}</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              variant="ghost"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={Boolean(problem) || contactLimitStopped}
              isLoading={isPending}
              onClick={() => {
                setError("");
                setLimitRefused(false);
                submit();
              }}
            >
              {mode === "add"
                ? "Add people"
                : schedule.mode === "schedule"
                  ? "Schedule drip"
                  : "Start drip"}
            </Button>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Starting a drip that people join by getting a tag: no audience and no
 * scheduling. Optionally adds the contacts who already have the tag.
 */
/** What happens once an automatic drip starts, in plain words. */
const startsText = (drip: Drip, leadDays?: number) => {
  switch (drip.trigger.type) {
    case "tag_added":
      return `From now on, anyone who gets the tag “${drip.trigger.tag}” joins on their own, whether you add it, an import does, a tagging rule or your store.`;
    case "ad_lead":
      return drip.trigger.adSourceIds?.length
        ? "From now on, anyone who messages you from one of the chosen ads joins on their own."
        : "From now on, anyone who messages you from one of your ads joins on their own.";
    case "lead_form":
      return `From now on, anyone who fills ${drip.trigger.leadFormIds?.length ? "one of the chosen lead forms" : "one of your lead forms"} joins on their own. ${leadDripRule(leadDays)}`;
    case "first_message":
      return "From now on, anyone who messages you for the first time joins on their own.";
    case "order_placed":
      return "From now on, anyone who places an order in your store joins on their own. If the order is cancelled, they leave the drip.";
    default:
      return "";
  }
};

function StartAutomaticDripDialog({
  drip,
  open,
  onOpenChange,
  onDone
}: DialogProps) {
  const queryClient = useQueryClient();
  const business = useBusinessName();
  // Only a tag drip can also take the people who already have the tag.
  const isTag = isTagDrip(drip);
  const tag = drip.trigger.tag || "";
  const [includeExisting, setIncludeExisting] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const contactLimitStatus = useOrganizationStore(
    (state) => state.activeOrganization?.contactLimitStatus
  );
  const contactLimitStopped = useContactLimitStopped();
  const [limitRefused, setLimitRefused] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIncludeExisting(false);
    setConsent(false);
    setError("");
    setLimitRefused(false);
  }, [open]);

  const { data: preview } = useQuery({
    queryKey: ["drip-audience-preview", drip.id, "tag", tag],
    queryFn: () =>
      previewDripAudience({
        dripId: drip.id,
        audience: { mode: "tags", tags: [tag], tagMatch: "any" }
      }),
    enabled: open && isTag
  });
  const existing = isTag ? (preview?.willJoin ?? 0) : 0;
  // A lead form drip: the server's days for its rule.
  const { data: leadFormsData } = useQuery({
    queryKey: ["lead-forms", drip.id, "rules"],
    queryFn: getLeadFormsOverview,
    enabled: open && drip.trigger.type === "lead_form",
    meta: { showToast: false }
  });
  const leadDays = leadFormsData?.data.rules.autoMessageMaxAgeDays;

  const { mutate: submit, isPending } = useMutation({
    mutationFn: () =>
      startDrip({
        dripId: drip.id,
        payload: isTag
          ? {
              consentConfirmed: true,
              includeExisting: includeExisting && existing > 0
            }
          : { consentConfirmed: true }
      }),
    meta: { showToast: false },
    onSuccess: ({ drip: saved }) => {
      rememberDrip(queryClient, saved);
      queryClient.invalidateQueries({ queryKey: ["drip-contacts", saved.id] });
      toast.success(
        !isTag
          ? "Drip started. People join on their own from now on."
          : includeExisting && existing > 0
            ? `Drip started. People with the tag “${tag}” are joining now, and anyone who gets it later joins too.`
            : `Drip started. Anyone who gets the tag “${tag}” joins from now on.`
      );
      onOpenChange(false);
      onDone?.(saved);
    },
    onError: (failure) => {
      setError(
        dripErrorMessage(failure, "That didn't work. Please try again.")
      );
      setLimitRefused(isContactLimitError(failure));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Review and start</DialogTitle>
          <DialogDescription>{startsText(drip, leadDays)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <DripReviewSummary drip={drip} />
          {existing > 0 && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 text-sm">
              <Checkbox
                checked={includeExisting}
                onCheckedChange={(value) => setIncludeExisting(value === true)}
                className="mt-0.5"
              />
              <span>
                {formatCount(existing)}{" "}
                {existing === 1
                  ? "contact already has this tag. Add them now too?"
                  : "contacts already have this tag. Add them now too?"}
              </span>
            </label>
          )}
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 text-sm">
            <Checkbox
              checked={consent}
              onCheckedChange={(value) => setConsent(value === true)}
              className="mt-0.5"
            />
            <span>
              {drip.trigger.type === "lead_form"
                ? `My lead form asks people to agree to WhatsApp messages from ${business}.`
                : `People who join this drip have agreed to get WhatsApp messages from ${business}.`}
            </span>
          </label>
          {/* Over the contact limit: say why, with Make room. */}
          {showsContactLimitNotice(limitRefused, contactLimitStatus) && (
            <ContactLimitNotice message={limitRefused ? error : null} />
          )}
          {error && !limitRefused && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="ghost"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={!consent || contactLimitStopped}
            isLoading={isPending}
            onClick={() => {
              setError("");
              setLimitRefused(false);
              submit();
            }}
          >
            Start drip
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
