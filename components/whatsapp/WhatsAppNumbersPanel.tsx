import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  MessageSquareText,
  Pencil,
  Smartphone,
  RefreshCw,
  ShieldAlert
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  activateWhatsAppPhoneNumber,
  deactivateWhatsAppPhoneNumber,
  getWhatsAppPhoneNumbers,
  replaceWhatsAppPhoneNumber,
  setDefaultWhatsAppPhoneNumber,
  refreshWhatsAppNumberHealth,
  syncWhatsAppPhoneNumbers
} from "@/client-api/functions/organizations";
import { WhatsAppPhoneNumber } from "@/client-api/types/organizations.type";
import { formatDate } from "@/lib/displayFormat";
import {
  isPaymentBlocked,
  PaymentBlockedCallout
} from "@/components/whatsapp/PaymentBlockedCallout";
import { isUsableWhatsAppNumber } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { PhoneAppImportLine } from "@/components/whatsapp/PhoneAppImportLine";
import { PhoneContactsImportSwitch } from "@/components/whatsapp/PhoneContactsImportSwitch";
import { PlansLink } from "@/components/billing/PlansLink";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { ListLoadingSkeleton } from "@/components/ui/loading-skeletons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { useLiveFlows } from "@/hooks/useLiveFlows";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { describeHealthAlert } from "@/lib/analyticsFormat";
import { businessAlertLines } from "@/lib/metaAlerts";
import {
  nameFinishText,
  nameReviewText,
  numberHealthWarning
} from "@/lib/numberHealth";
import {
  ChangeDisplayNameDialog,
  FinishDisplayNameDialog
} from "@/components/whatsapp/DisplayName";
import { showsPhoneContactsImport } from "@/lib/phoneContactsImport";
import { ReplaceNumberDialog } from "@/components/whatsapp/ReplaceNumberDialog";
import {
  connectionLabel,
  numberStatusLabel,
  numberSubtitle,
  numberTitle
} from "@/components/whatsapp/numberWords";

// The backend's name for a flow nobody has named yet.
const DEFAULT_FLOW_NAME = "Untitled Bot Canvas";

const errorMessage = (error: AxiosError<{ message?: string }>) =>
  error.response?.data?.message ||
  "That didn't work. Please try again in a moment.";

type Tone = "good" | "warn" | "bad" | "unknown";

const toneDot: Record<Tone, string> = {
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
  unknown: "bg-slate-300"
};

const connectionTone = (
  status: WhatsAppPhoneNumber["connectionStatus"]
): Tone =>
  status === "ready" ? "good" : status === "pending" ? "warn" : "bad";

const qualityTone = (rating?: string): Tone => {
  const value = (rating || "").toUpperCase();
  if (value === "GREEN") return "good";
  if (value === "YELLOW") return "warn";
  if (value === "RED") return "bad";
  return "unknown";
};

const titleCase = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

// Meta rates quality with colours; people read High, Medium and Low.
const QUALITY_LABELS: Record<string, string> = {
  GREEN: "High",
  YELLOW: "Medium",
  RED: "Low"
};
const qualityLabel = (rating?: string) =>
  rating
    ? QUALITY_LABELS[rating.toUpperCase()] || titleCase(rating)
    : "Not rated yet";

function StatusDot({ tone }: { tone: Tone }) {
  return <span className={cn("size-2 shrink-0 rounded-full", toneDot[tone])} />;
}

/** One small fact on a number card: a label over its value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 bg-white px-2.5 py-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 flex min-w-0 items-center gap-1.5 font-medium">
        {children}
      </dd>
    </div>
  );
}

/**
 * A number's problem in two lines: what's wrong in bold, then a short
 * why (two lines at most; all of it on hover).
 */
function ProblemBanner({
  tone,
  title,
  detail
}: {
  tone: "warn" | "bad";
  title: string;
  detail?: string | null;
}) {
  return (
    <div
      className={cn(
        "mt-3 flex gap-2.5 rounded-lg border p-3 text-xs",
        tone === "bad"
          ? "border-red-200 bg-red-50 text-red-900"
          : "border-amber-200 bg-amber-50 text-amber-900"
      )}
    >
      <ShieldAlert
        className={cn(
          "mt-px size-4 shrink-0",
          tone === "bad" ? "text-red-600" : "text-amber-600"
        )}
        aria-hidden
      />
      <div className="min-w-0">
        <p className="text-sm font-semibold overflow-wrap-anywhere">{title}</p>
        {detail && (
          <p
            className="mt-0.5 line-clamp-2 overflow-wrap-anywhere"
            title={detail}
          >
            {detail}
          </p>
        )}
      </div>
    </div>
  );
}

export default function WhatsAppNumbersPanel({
  onAddNumber,
  onReconnect,
  addingNumber = false
}: {
  onAddNumber: () => void;
  /** Opens Meta's window for the WhatsApp Business app again. */
  onReconnect?: () => void;
  addingNumber?: boolean;
}) {
  const { can, isOwner, isOwnerOrAdmin } = useCurrentMembership();
  // Each action only for the people the server lets use it: adding and
  // connecting again is the owner's (Facebook's window); names and
  // replacing are owners' and admins'; the rest needs numbers access.
  const canManage = can("whatsapp_numbers:manage");
  const canChangeNames = Boolean(isOwnerOrAdmin) && canManage;
  const canReplace = canChangeNames;
  const canConnect = Boolean(isOwner);
  const [replacing, setReplacing] = useState<WhatsAppPhoneNumber | null>(null);
  const [nameDialog, setNameDialog] = useState<{
    kind: "change" | "finish";
    number: WhatsAppPhoneNumber;
  } | null>(null);
  const canSeeFlows = can("flows:manage");
  const { effectiveCanvasFor } = useLiveFlows();
  const queryClient = useQueryClient();
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const subscriptionStatus = useOrganizationStore(
    (state) => state.activeOrganization?.subscriptionStatus
  );
  const businessAlerts = useOrganizationStore(
    (state) => state.activeOrganization?.metaConfig?.activeAlerts
  );
  const canSelfDeactivate = !["active", "trialing"].includes(
    subscriptionStatus || ""
  );
  const queryKey = ["whatsapp-phone-numbers", organizationId];
  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey,
    queryFn: getWhatsAppPhoneNumbers,
    enabled: Boolean(organizationId) && can("whatsapp_numbers:view"),
    refetchOnMount: "always"
  });
  const summary = data?.data;
  const alertLines = businessAlertLines(
    businessAlerts,
    summary?.phoneNumbers,
    isPaymentBlocked
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey });
  };

  // Meta's health and name for each active number, read again once per
  // visit (the server asks Meta at most once a minute per number).
  const healthCheckedRef = useRef(false);
  const activeNumberIds = (summary?.phoneNumbers || [])
    .filter((number) => number.status === "active")
    .map((number) => number.id)
    .join(",");
  useEffect(() => {
    if (healthCheckedRef.current || !activeNumberIds) return;
    healthCheckedRef.current = true;
    void Promise.allSettled(
      activeNumberIds.split(",").map((id) => refreshWhatsAppNumberHealth(id))
    ).then((results) => {
      if (results.some((result) => result.status === "fulfilled")) {
        void queryClient.invalidateQueries({
          queryKey: ["whatsapp-phone-numbers", organizationId]
        });
      }
    });
  }, [activeNumberIds, organizationId, queryClient]);
  const mutationOptions = {
    onSuccess: refresh,
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(errorMessage(error))
  };
  const syncMutation = useMutation({
    mutationFn: syncWhatsAppPhoneNumbers,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("WhatsApp numbers are up to date.");
      await refresh();
    },
    onError: mutationOptions.onError
  });
  const defaultMutation = useMutation({
    mutationFn: setDefaultWhatsAppPhoneNumber,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("Default WhatsApp number updated.");
      await refresh();
    },
    onError: mutationOptions.onError
  });
  const activateMutation = useMutation({
    mutationFn: activateWhatsAppPhoneNumber,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("WhatsApp number activated.");
      await refresh();
    },
    onError: mutationOptions.onError
  });
  const deactivateMutation = useMutation({
    mutationFn: deactivateWhatsAppPhoneNumber,
    meta: { showToast: false },
    onSuccess: async () => {
      toast.success("WhatsApp number deactivated.");
      await refresh();
    },
    onError: mutationOptions.onError
  });
  // Replace only archives the old number -- it doesn't connect a
  // replacement. Deliberately not auto-launching the "Add WhatsApp number"
  // popup here: this resolves in an async onSuccess, outside the original
  // click's call stack, so a same-turn FB.login() popup would very likely
  // get blocked by the browser's popup blocker. Refreshing just re-enables
  // "Add WhatsApp number" with the freed-up slot for the customer to click.
  const replaceMutation = useMutation({
    mutationFn: replaceWhatsAppPhoneNumber,
    meta: { showToast: false },
    onSuccess: async () => {
      setReplacing(null);
      toast.success(
        "Number replaced. Now connect the new one with Add WhatsApp number."
      );
      await refresh();
    },
    onError: mutationOptions.onError
  });
  const namesToFinish = (summary?.phoneNumbers || []).filter(
    (number) => number.name?.finishBy
  );

  const isMutating =
    defaultMutation.isPending ||
    activateMutation.isPending ||
    deactivateMutation.isPending ||
    replaceMutation.isPending;

  return (
    <section
      id="whatsapp-numbers"
      className="scroll-mt-24 rounded-lg border bg-white p-6 shadow-xs"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareText className="size-5 text-emerald-600" />
            <h2 className="font-heading text-xl font-semibold">
              WhatsApp phone numbers
            </h2>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Each number has its own chats and can answer with its own flow.
          </p>
          {summary && (
            <p className="mt-2 text-xs text-muted-foreground">
              {summary.planLimit === null
                ? `${summary.activeCount} in use · no limit on your plan`
                : `${summary.activeCount} of ${summary.planLimit} numbers in use`}
              {summary.remainingActiveSlots === 0 && (
                <>
                  .{" "}
                  <PlansLink className="font-medium text-primary hover:underline">
                    Upgrade for more
                  </PlansLink>
                  , or replace one below.
                </>
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
            >
              {syncMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Refresh numbers
            </Button>
          )}
          {canConnect && summary?.remainingActiveSlots !== 0 && (
            <Button size="sm" onClick={onAddNumber} disabled={addingNumber}>
              {addingNumber && <Loader2 className="size-4 animate-spin" />}
              Add WhatsApp number
            </Button>
          )}
        </div>
      </div>

      {/* A new name WhatsApp approved, waiting for the PIN. */}
      {!isLoading && canChangeNames && namesToFinish.length > 0 && (
        <ul aria-label="Names to finish" className="mt-5 space-y-2">
          {namesToFinish.map((number) => (
            <li
              key={number.id}
              className="flex flex-col gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center"
            >
              <p className="min-w-0 flex-1 overflow-wrap-anywhere">
                {nameFinishText(number.name)}
                {summary && summary.phoneNumbers.length > 1 && (
                  <span className="text-amber-800">
                    {" "}
                    ({numberTitle(number)})
                  </span>
                )}
              </p>
              <Button
                size="sm"
                className="shrink-0 self-start sm:self-auto"
                onClick={() => setNameDialog({ kind: "finish", number })}
              >
                Finish
              </Button>
            </li>
          ))}
        </ul>
      )}

      {/* Meta's warnings for the whole account, as on Analytics. */}
      {!isLoading && alertLines.length > 0 && (
        <ul aria-label="WhatsApp warnings" className="mt-5 space-y-2">
          {alertLines.map((line) => (
            <li
              key={line.key}
              className={cn(
                "flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-center",
                line.isCritical
                  ? "border-red-200 bg-red-50 text-red-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              )}
            >
              <ShieldAlert className="hidden size-4 shrink-0 sm:block" />
              <p className="min-w-0 flex-1 overflow-wrap-anywhere">
                {line.text}
              </p>
              {line.action?.kind === "reconnect" &&
              onReconnect &&
              canConnect ? (
                <Button
                  size="sm"
                  className="shrink-0 self-start sm:self-auto"
                  onClick={onReconnect}
                >
                  {line.action.label}
                </Button>
              ) : line.action?.kind === "link" ? (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="shrink-0 self-start bg-white sm:self-auto"
                >
                  <a href={line.action.href} target="_blank" rel="noreferrer">
                    {line.action.label}
                    <ExternalLink className="size-4" />
                  </a>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {isLoading ? (
        <ListLoadingSkeleton className="mt-5" rows={2} />
      ) : summary?.phoneNumbers.length ? (
        <div className="mt-5 grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          {summary.phoneNumbers.map((number) => {
            // Same rule as the Flows tab: the number's own flow, else the
            // default. Only for active numbers members can manage flows for.
            const showFlow = canSeeFlows && isUsableWhatsAppNumber(number);
            const flow = showFlow ? effectiveCanvasFor(number) : null;
            // Connected and active, but Meta won't send from it until a
            // payment method is added: say so instead of "Active".
            const cantSend =
              number.status === "active" && isPaymentBlocked(number);
            // Also used in the WhatsApp Business app on the phone.
            const isAppNumber = Boolean(number.coexistenceEnabled);
            const isUnlinked =
              isAppNumber && number.coexistenceStatus === "disconnected";
            // WhatsApp limiting or stopping the number, in its words.
            const health = numberHealthWarning(number);
            // A name change under review, turned down, or out of time.
            const nameReview = number.name?.finishBy
              ? ""
              : nameReviewText(number.name);
            // One problem at a time, the most urgent: payment, WhatsApp
            // limiting or stopping it, then its other warnings.
            const problem = isPaymentBlocked(number) ? (
              <PaymentBlockedCallout number={number} />
            ) : health ? (
              <ProblemBanner
                tone={health.isBlocked ? "bad" : "warn"}
                title={health.text}
                detail={health.detail}
              />
            ) : number.activeAlerts?.length ? (
              <ProblemBanner
                tone="warn"
                title={describeHealthAlert(number.activeAlerts[0]).text}
              />
            ) : null;
            const canMakeDefault =
              canManage && !number.isDefault && number.status === "active";
            const canRename =
              canChangeNames &&
              !nameReview &&
              !number.name?.finishBy &&
              number.name?.canChange;
            const renameBlockedText =
              canChangeNames &&
              number.name &&
              !number.name.canChange &&
              number.name.cannotChangeText
                ? number.name.cannotChangeText
                : null;
            const replaceState = !canManage
              ? null
              : number.status !== "active"
                ? null
                : canSelfDeactivate
                  ? "deactivate"
                  : !canReplace
                    ? null
                    : summary.nextReplacementAllowedAt
                      ? "later"
                      : "replace";
            const hasMore = Boolean(
              canRename || renameBlockedText || replaceState
            );
            return (
              <article
                key={number.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-white"
              >
                <div className="p-4">
                  {/* Name and number, and where it stands, on one line. */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {numberTitle(number)}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        {numberSubtitle(number) &&
                          numberSubtitle(number) !== numberTitle(number) && (
                            <span className="truncate tabular-nums">
                              {numberSubtitle(number)}
                            </span>
                          )}
                        {isAppNumber && (
                          <span className="inline-flex items-center gap-1 text-sky-700">
                            <Smartphone className="size-3" aria-hidden />
                            WhatsApp Business app
                          </span>
                        )}
                      </p>
                      {nameReview && (
                        <p
                          className={cn(
                            "mt-1 text-xs",
                            number.name?.requestedStatus === "PENDING_REVIEW"
                              ? "text-muted-foreground"
                              : "text-amber-800"
                          )}
                        >
                          {nameReview}
                          {canChangeNames &&
                            number.name?.canChange &&
                            number.name.requestedStatus !==
                              "PENDING_REVIEW" && (
                              <>
                                {" "}
                                <button
                                  type="button"
                                  className="cursor-pointer font-medium text-primary hover:underline"
                                  onClick={() =>
                                    setNameDialog({ kind: "change", number })
                                  }
                                >
                                  {number.name.finishExpired
                                    ? "Ask again"
                                    : "Try another name"}
                                </button>
                              </>
                            )}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      {number.isDefault && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex cursor-default">
                              <Badge className="bg-emerald-100 text-emerald-800">
                                Default
                              </Badge>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            Used when a sender isn&apos;t picked, e.g. for
                            broadcasts and tests.
                          </TooltipContent>
                        </Tooltip>
                      )}
                      {isUnlinked ? (
                        <Badge className="bg-amber-100 text-amber-900">
                          Unlinked
                        </Badge>
                      ) : cantSend ? (
                        <Badge className="bg-amber-100 text-amber-900">
                          Can&apos;t send yet
                        </Badge>
                      ) : (
                        <Badge
                          variant={
                            number.status === "active" ? "default" : "secondary"
                          }
                        >
                          {numberStatusLabel(number.status)}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Three small facts side by side. */}
                  <dl
                    className={cn(
                      "mt-3 grid gap-px overflow-hidden rounded-lg border bg-border text-xs",
                      showFlow ? "grid-cols-3" : "grid-cols-2"
                    )}
                  >
                    <Fact label="Connection">
                      <StatusDot
                        tone={
                          isUnlinked
                            ? "bad"
                            : cantSend
                              ? "warn"
                              : connectionTone(number.connectionStatus)
                        }
                      />
                      {isUnlinked
                        ? "Unlinked"
                        : cantSend
                          ? "Receiving only"
                          : connectionLabel(number.connectionStatus)}
                    </Fact>
                    <Fact label="Quality">
                      <StatusDot tone={qualityTone(number.qualityRating)} />
                      {qualityLabel(number.qualityRating)}
                    </Fact>
                    {showFlow && (
                      <Fact label="Flow">
                        {/* Straight to the editor, where it can be renamed. */}
                        <Link
                          href={flow ? `/bot/flows/${flow._id}` : "/bot/flows"}
                          className="truncate hover:text-primary hover:underline"
                        >
                          {!flow
                            ? "None"
                            : flow.name === DEFAULT_FLOW_NAME
                              ? "Untitled flow"
                              : flow.name}
                        </Link>
                      </Fact>
                    )}
                  </dl>

                  {problem}

                  {isUnlinked &&
                    (onReconnect && canConnect ? (
                      <Button size="sm" className="mt-3" onClick={onReconnect}>
                        Connect again
                      </Button>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">
                        The workspace owner can connect it again.
                      </p>
                    ))}
                </div>

                {/* The phone app's settings, together in one place. */}
                {isAppNumber && !isUnlinked && (
                  <div className="border-t bg-slate-50/70 px-4 py-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Smartphone className="size-3.5" aria-hidden />
                      WhatsApp Business app
                    </p>
                    {showsPhoneContactsImport(number) && (
                      <PhoneContactsImportSwitch
                        number={number}
                        className="mt-2"
                      />
                    )}
                    <PhoneAppImportLine number={number} />
                    <p
                      className="mt-2 text-xs text-muted-foreground"
                      title="WhatsApp unlinks the number after about 14 days without the app."
                    >
                      Open the app on your phone every few days. WhatsApp
                      unlinks the number after about 14 days without it.
                    </p>
                  </div>
                )}

                {(canMakeDefault ||
                  (canManage && number.status !== "active") ||
                  hasMore) && (
                  <div className="mt-auto flex items-center justify-end gap-2 border-t px-4 py-2.5">
                    {canManage && number.status !== "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          isMutating ||
                          number.connectionStatus !== "ready" ||
                          summary.remainingActiveSlots === 0
                        }
                        onClick={() => activateMutation.mutate(number.id)}
                      >
                        {summary.remainingActiveSlots === 0
                          ? "Plan limit reached"
                          : "Activate"}
                      </Button>
                    )}
                    {canMakeDefault && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isMutating}
                        onClick={() => defaultMutation.mutate(number.id)}
                      >
                        <CheckCircle2 className="size-4" />
                        Make default
                      </Button>
                    )}
                    {hasMore && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`More for ${numberTitle(number)}`}
                          >
                            More
                            <ChevronDown className="size-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-64">
                          {canRename && (
                            <DropdownMenuItem
                              onSelect={() =>
                                setNameDialog({ kind: "change", number })
                              }
                            >
                              <Pencil className="size-4" />
                              Change name
                            </DropdownMenuItem>
                          )}
                          {renameBlockedText && (
                            <DropdownMenuItem
                              disabled
                              className="flex-col items-start gap-0.5"
                            >
                              <span className="flex items-center gap-2">
                                <Pencil className="size-4" />
                                Change name
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {renameBlockedText}
                              </span>
                            </DropdownMenuItem>
                          )}
                          {replaceState === "deactivate" && (
                            <DropdownMenuItem
                              disabled={isMutating}
                              onSelect={() =>
                                deactivateMutation.mutate(number.id)
                              }
                            >
                              Deactivate
                            </DropdownMenuItem>
                          )}
                          {replaceState === "replace" && (
                            <DropdownMenuItem
                              variant="destructive"
                              disabled={isMutating}
                              onSelect={() => setReplacing(number)}
                            >
                              Replace number
                            </DropdownMenuItem>
                          )}
                          {replaceState === "later" && (
                            <DropdownMenuItem disabled>
                              Replace number from{" "}
                              {formatDate(summary.nextReplacementAllowedAt)}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : isError && !summary ? (
        <div
          role="alert"
          className="mt-5 flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground"
        >
          <p className="flex items-center gap-2">
            <AlertCircle className="size-4 text-destructive" />
            Couldn&apos;t load your WhatsApp numbers.
          </p>
          <Button
            size="sm"
            variant="outline"
            isLoading={isRefetching}
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </div>
      ) : (
        <div className="mt-5 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No WhatsApp numbers have been connected to this workspace yet.
        </div>
      )}
      <ReplaceNumberDialog
        number={replacing}
        isOnlyActive={
          (summary?.phoneNumbers || []).filter(
            (number) => number.status === "active"
          ).length <= 1
        }
        isPending={replaceMutation.isPending}
        onOpenChange={(open) => !open && setReplacing(null)}
        onConfirm={() => replacing && replaceMutation.mutate(replacing.id)}
      />
      <ChangeDisplayNameDialog
        number={nameDialog?.kind === "change" ? nameDialog.number : null}
        open={nameDialog?.kind === "change"}
        onOpenChange={(open) => !open && setNameDialog(null)}
      />
      <FinishDisplayNameDialog
        number={nameDialog?.kind === "finish" ? nameDialog.number : null}
        open={nameDialog?.kind === "finish"}
        onOpenChange={(open) => !open && setNameDialog(null)}
      />
    </section>
  );
}
