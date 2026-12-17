"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Info,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Square,
  Trash2,
  UserPlus,
  Wrench
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  archiveDrip,
  cancelDripStart,
  deleteDrip,
  getDrip,
  getDripReport,
  pauseDrip,
  resumeDrip
} from "@/client-api/functions/drips";
import { Drip, DripPeopleTab } from "@/client-api/types/drips.type";
import { PlansLink } from "@/components/billing/PlansLink";
import { PermissionGate } from "@/components/common/NoAccess";
import { ConfirmDialog } from "@/components/drips/ConfirmDialog";
import { DripAudienceDialog } from "@/components/drips/DripAudienceDialog";
import { DripBuilder } from "@/components/drips/DripBuilder";
import { rememberDrip } from "@/components/drips/dripCache";
import { DripPeople } from "@/components/drips/DripPeople";
import { DripResults } from "@/components/drips/DripResults";
import { DripStatusBadge } from "@/components/shared/StatusBadges";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useWhatsAppNumberContext } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import AppLayout from "@/layouts/AppLayout";
import {
  dripErrorMessage,
  dripJoinSentence,
  formatDripTime,
  getDripState,
  isAutomaticDrip,
  ON_REPLY_SHORT,
  sendHoursWords,
  spanWords,
  timeZoneWords,
  waitingForPeopleText
} from "@/lib/drips";
import { cn } from "@/lib/utils";

type Tab = "results" | "people" | "messages";
type Action = "pause" | "resume" | "archive" | "delete" | "cancel_start";

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "results", label: "Results" },
  { value: "people", label: "People" },
  { value: "messages", label: "Messages & settings" }
];

/** "Starts when someone gets the tag “New Lead” · 3 messages over 7 days · …". */
const summaryLine = (drip: Drip, senderLabel: string) => {
  const total = drip.steps.reduce((sum, step) => sum + step.delayMinutes, 0);
  return [
    dripJoinSentence(drip.trigger, drip.welcomeFormId),
    drip.steps.length === 1
      ? "1 message"
      : `${drip.steps.length} messages ${spanWords(total)}`,
    sendHoursWords(drip.sendWindow),
    ON_REPLY_SHORT[drip.onReply],
    senderLabel && `from ${senderLabel}`
  ]
    .filter(Boolean)
    .join(" · ");
};

/** What fixes a drip Whatching paused, when it isn't one message. */
const fixLink = (drip: Drip) => {
  if (drip.needsFixText) return { href: "/store", label: "Open Store page" };
  switch (drip.pausedReason) {
    case "plan_does_not_include_drips":
      return { href: "plans", label: "Choose a plan" };
    case "whatsapp_not_connected":
    case "whatsapp_disconnected":
      return { href: "/overview", label: "Check the number" };
    default:
      return null;
  }
};

function DripDetailContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const dripId =
    typeof router.query.dripId === "string" ? router.query.dripId : "";
  const { numbers } = useWhatsAppNumberContext();

  const [tab, setTab] = useState<Tab>("results");
  const [focusStep, setFocusStep] = useState<number | null>(null);
  const [peopleStatus, setPeopleStatus] = useState<DripPeopleTab>("active");
  const [peopleReason, setPeopleReason] = useState("");
  const [audienceMode, setAudienceMode] = useState<"start" | "add" | null>(
    null
  );
  const [confirm, setConfirm] = useState<
    "archive" | "delete" | "cancel_start" | null
  >(null);

  const {
    data: drip,
    isLoading,
    isError,
    error,
    refetch
  } = useQuery({
    queryKey: ["drip", dripId],
    queryFn: () => getDrip(dripId),
    enabled: Boolean(dripId),
    refetchOnMount: "always"
  });
  const isDraft = drip?.status === "draft";

  const { data: report } = useQuery({
    queryKey: ["drip-report", dripId],
    queryFn: () => getDripReport(dripId),
    enabled: Boolean(dripId) && Boolean(drip) && !isDraft,
    refetchInterval: drip?.status === "active" ? 10_000 : false
  });
  // The report carries the freshest totals and state.
  const current: Drip | undefined = report?.drip || drip;
  const state = getDripState(current);
  const automatic = isAutomaticDrip(current);

  // Coming from "New drip" with "Next: review and start".
  useEffect(() => {
    if (router.query.start === "1" && drip?.status === "draft") {
      setAudienceMode("start");
      router.replace(`/drips/${dripId}`, undefined, { shallow: true });
    }
  }, [drip?.status, dripId, router]);

  const action = useMutation({
    mutationFn: async (kind: Action) => {
      if (kind === "delete") {
        await deleteDrip(dripId);
        return { kind, saved: null };
      }
      const run = {
        pause: pauseDrip,
        resume: resumeDrip,
        archive: archiveDrip,
        cancel_start: cancelDripStart
      };
      return { kind, saved: await run[kind](dripId) };
    },
    meta: { showToast: false },
    onSuccess: ({ kind, saved }) => {
      setConfirm(null);
      if (kind === "delete") {
        toast.success("Draft deleted.");
        queryClient.invalidateQueries({ queryKey: ["drips"] });
        router.push("/drips");
        return;
      }
      if (saved) rememberDrip(queryClient, saved);
      queryClient.invalidateQueries({ queryKey: ["drip-report", dripId] });
      toast.success(
        {
          pause: "Drip paused. Nobody gets messages until you resume it.",
          resume: "Drip resumed.",
          archive: "Drip ended.",
          cancel_start: "The start is cancelled. The drip is a draft again."
        }[kind]
      );
    },
    onError: (failure) => {
      setConfirm(null);
      toast.error(
        dripErrorMessage(failure, "That didn't work. Please try again.")
      );
    }
  });
  const busy = (kind: Action) => action.isPending && action.variables === kind;

  const showPeople = (status: DripPeopleTab, reason = "") => {
    setPeopleStatus(status);
    setPeopleReason(reason);
    setTab("people");
  };
  const fixMessage = (step: number) => {
    setFocusStep(step);
    setTab("messages");
  };

  const senderLabel =
    current && numbers.length > 1
      ? numbers.find((item) => item.phoneNumberId === current.phoneNumberId)
          ?.displayPhoneNumber || ""
      : "";
  const notFound =
    (error as { response?: { status?: number } } | null)?.response?.status ===
    404;

  const canEnd = !["draft", "ended"].includes(state);
  const addPeopleButton = (primary: boolean) => (
    <Button
      variant={primary ? "default" : "outline"}
      onClick={() => setAudienceMode("add")}
    >
      <UserPlus className="size-4" />
      Add people
    </Button>
  );

  const showPause =
    state === "running" ||
    state === "waiting_for_people" ||
    (state === "needs_fix" && current?.status === "active");
  const showAdd = !automatic && (state === "running" || state === "done");
  // With nothing but "…", it sits beside the name instead of on a line
  // of its own (on a phone).
  const onlyMenu = canEnd && !showPause && !showAdd;
  const moreMenu = canEnd && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="More actions">
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {automatic && ["running", "waiting_for_people"].includes(state) && (
          <DropdownMenuItem onSelect={() => setAudienceMode("add")}>
            <UserPlus className="size-4" />
            Add people yourself
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          className="text-destructive"
          onSelect={() => setConfirm("archive")}
        >
          <Square className="size-4" />
          End drip
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const headerActions = current && !onlyMenu && (
    <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
      {state === "draft" && (
        <Button variant="outline" onClick={() => setConfirm("delete")}>
          <Trash2 className="size-4" />
          Delete draft
        </Button>
      )}
      {showPause && (
        <Button
          variant="outline"
          isLoading={busy("pause")}
          onClick={() => action.mutate("pause")}
        >
          <PauseCircle className="size-4" />
          Pause
        </Button>
      )}
      {/* Drips you fill get people from here; automatic ones from "…". */}
      {showAdd && addPeopleButton(true)}
      {moreMenu}
    </div>
  );

  const stateBanner = (() => {
    if (!current) return null;
    const timezone = current.sendWindow?.timezone;
    switch (state) {
      case "scheduled":
        return (
          <Banner tone="blue" icon={CalendarClock}>
            <p className="flex-1">
              Starts {formatDripTime(current.startsAt, timezone)} (
              {timeZoneWords(timezone)}). Nobody gets anything before then.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="bg-white"
              onClick={() => setConfirm("cancel_start")}
            >
              Cancel start
            </Button>
          </Banner>
        );
      case "waiting_for_people":
        return (
          <Banner tone="blue" icon={Info}>
            <p className="flex-1">{waitingForPeopleText(current.trigger)}</p>
          </Banner>
        );
      case "done":
        return (
          <Banner tone="green" icon={CheckCircle2}>
            <p className="flex-1">Done: everyone got every message.</p>
          </Banner>
        );
      case "paused":
        return (
          <Banner tone="orange" icon={PauseCircle}>
            <p className="flex-1">
              {current.pausedReasonText || "You paused this drip."} Nobody gets
              messages while it&apos;s paused.
            </p>
            <Button
              size="sm"
              isLoading={busy("resume")}
              onClick={() => action.mutate("resume")}
            >
              <PlayCircle className="size-4" />
              Resume
            </Button>
          </Banner>
        );
      case "needs_fix": {
        const link = fixLink(current);
        return (
          <Banner tone="red" icon={AlertTriangle}>
            <div className="flex-1 space-y-1">
              <p>
                {current.pausedReasonText ||
                  current.needsFixText ||
                  "This drip is paused until something is fixed."}
              </p>
              {current.pausedStep ? (
                <p className="text-xs">
                  Nobody misses this message. It goes out to them once it&apos;s
                  fixed and you resume.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {current.pausedStep ? (
                <Button
                  size="sm"
                  onClick={() => fixMessage(current.pausedStep as number)}
                >
                  <Wrench className="size-4" />
                  Fix message {current.pausedStep}
                </Button>
              ) : link?.href === "plans" ? (
                <Button size="sm" asChild>
                  <PlansLink>{link.label}</PlansLink>
                </Button>
              ) : link ? (
                <Button size="sm" asChild>
                  <Link href={link.href}>{link.label}</Link>
                </Button>
              ) : null}
              {current.status === "paused" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="bg-white"
                  isLoading={busy("resume")}
                  onClick={() => action.mutate("resume")}
                >
                  Resume
                </Button>
              )}
            </div>
          </Banner>
        );
      }
      case "ended":
        return (
          <p className="mt-4 rounded-md bg-muted p-3 text-sm text-muted-foreground">
            This drip has ended. Nobody gets messages from it any more, and it
            can&apos;t be changed.
          </p>
        );
      default:
        return null;
    }
  })();

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-5">
        <Link
          href="/drips"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Drip campaigns
        </Link>

        {isError ? (
          <div className="flex flex-col gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <ShieldAlert className="size-5 shrink-0 text-destructive" />
            <p className="flex-1 text-sm text-destructive">
              {dripErrorMessage(error, "This drip couldn't be loaded.")}
            </p>
            {!notFound && (
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                <RefreshCw className="size-4" />
                Retry
              </Button>
            )}
          </div>
        ) : isLoading || !current ? (
          <>
            <Skeleton className="h-28 rounded-lg" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-28 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-64 rounded-lg" />
          </>
        ) : (
          <>
            <section className="rounded-lg bg-white p-5 shadow-xs">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate font-heading text-2xl font-semibold">
                      {current.name}
                    </h1>
                    <DripStatusBadge drip={current} />
                    {onlyMenu && <span className="ml-auto">{moreMenu}</span>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {isDraft
                      ? "Not started yet. Nothing is sent until you start it."
                      : summaryLine(current, senderLabel)}
                  </p>
                </div>
                {headerActions}
              </div>
              {stateBanner}
            </section>

            {isDraft ? (
              <DripBuilder
                key={current.id}
                drip={current}
                onSaved={(saved, intent) => {
                  if (intent === "next") setAudienceMode("start");
                }}
              />
            ) : (
              <>
                <nav
                  aria-label="Drip sections"
                  className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1.5 shadow-xs"
                >
                  {TABS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-current={tab === item.value ? "page" : undefined}
                      onClick={() => setTab(item.value)}
                      className={cn(
                        "shrink-0 cursor-pointer rounded-md px-4 py-2 text-sm font-medium transition",
                        tab === item.value
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </nav>

                {tab === "results" &&
                  (report ? (
                    <DripResults report={report} onShowPeople={showPeople} />
                  ) : (
                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} className="h-28 rounded-lg" />
                      ))}
                    </div>
                  ))}
                {tab === "people" && (
                  <DripPeople
                    drip={current}
                    status={peopleStatus}
                    stopReason={peopleReason}
                    stopReasons={report?.stopReasons || []}
                    onFilterChange={(status, reason) => {
                      setPeopleStatus(status);
                      setPeopleReason(reason);
                    }}
                  />
                )}
                {tab === "messages" && (
                  <DripBuilder
                    key={`${current.id}-${current.status}`}
                    drip={current}
                    focusStep={focusStep}
                    onSaved={() => undefined}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>

      {current && audienceMode && (
        <DripAudienceDialog
          drip={current}
          mode={audienceMode}
          open={Boolean(audienceMode)}
          onOpenChange={(open) => !open && setAudienceMode(null)}
          onDone={() => {
            setTab("results");
            refetch();
          }}
        />
      )}
      <ConfirmDialog
        open={confirm === "archive"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="End this drip?"
        body="Everyone still in it stops getting messages. You can still see the results, but the drip can't be started again. This can't be undone."
        action="End drip"
        isPending={action.isPending}
        onConfirm={() => action.mutate("archive")}
      />
      <ConfirmDialog
        open={confirm === "cancel_start"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Cancel the start?"
        body="The drip goes back to a draft and nobody gets anything."
        action="Cancel start"
        isPending={action.isPending}
        onConfirm={() => action.mutate("cancel_start")}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Delete this draft?"
        body="Nothing has been sent from it. This can't be undone."
        action="Delete draft"
        isPending={action.isPending}
        onConfirm={() => action.mutate("delete")}
      />
    </AppLayout>
  );
}

const BANNER_TONES = {
  blue: "border-sky-200 bg-sky-50 text-sky-950 [&_svg.banner-icon]:text-sky-600",
  green:
    "border-emerald-200 bg-emerald-50 text-emerald-950 [&_svg.banner-icon]:text-emerald-600",
  orange:
    "border-orange-200 bg-orange-50 text-orange-950 [&_svg.banner-icon]:text-orange-600",
  red: "border-red-200 bg-red-50 text-red-950 [&_svg.banner-icon]:text-red-600"
} as const;

function Banner({
  tone,
  icon: Icon,
  children
}: {
  tone: keyof typeof BANNER_TONES;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "mt-4 flex flex-col gap-3 rounded-md border p-3 text-sm sm:flex-row sm:items-center",
        BANNER_TONES[tone]
      )}
    >
      <Icon className="banner-icon size-4 shrink-0" />
      {children}
    </div>
  );
}

export default function DripDetailPage() {
  return (
    <PermissionGate permission="broadcasts:manage" feature="Drip campaigns">
      <DripDetailContent />
    </PermissionGate>
  );
}
