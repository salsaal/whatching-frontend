import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ShoppingBag,
  Target,
  Users
} from "lucide-react";
import { Fragment, useState } from "react";

import {
  DripContactStatus,
  DripReport,
  DripStepReport,
  DripStopReasonCount,
  DripWaitingReason
} from "@/client-api/types/drips.type";
import {
  formatCount,
  formatPercent,
  humanizeTemplateName
} from "@/lib/displayFormat";
import {
  DRIP_WAITING_TEXT,
  didNotArrive,
  formatDripTime,
  joinedBreakdown
} from "@/lib/drips";
import { formatOrderTotal } from "@/lib/store";
import { cn } from "@/lib/utils";

// Reaching the goal is a success, never "stopped early" (older servers
// don't mark it, so the two goal reasons are known here too).
const GOAL_REASONS = new Set(["goal_reached", "ordered"]);
const isGoal = (reason: DripStopReasonCount) =>
  reason.isGoal ?? GOAL_REASONS.has(reason.reason);

function Tile({
  label,
  value,
  sub,
  extra,
  icon: Icon,
  onClick
}: {
  label: string;
  value: number | string;
  sub: string;
  /** A second small line. */
  extra?: string;
  icon: React.ElementType;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        "min-w-0 rounded-lg bg-white p-4 text-left shadow-xs transition",
        onClick && "cursor-pointer hover:ring-1 hover:ring-primary/30"
      )}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="size-4 shrink-0 text-primary" />
      </span>
      <span className="mt-2 block font-heading text-2xl font-semibold break-words">
        {typeof value === "number" ? formatCount(value) : value}
      </span>
      <span className="mt-0.5 block text-xs text-muted-foreground">{sub}</span>
      {extra && (
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {extra}
        </span>
      )}
    </button>
  );
}

/** Why some of one message's sends didn't arrive, and stops after it. */
const stepDetails = (step: DripStepReport) =>
  [
    step.notDelivered > 0 &&
      `${formatCount(step.notDelivered)} not delivered: WhatsApp limits how many offers one person gets from all businesses. We tried once more a day later.`,
    step.failed > 0 && `${formatCount(step.failed)} failed to send.`,
    step.skipped > 0 &&
      `${formatCount(step.skipped)} skipped: they couldn't be messaged any more.`,
    step.retrying > 0 &&
      `${formatCount(step.retrying)} still trying: waiting for the second try, or for your daily sending limit to reset.`
  ].filter(Boolean) as string[];

/** "3 turned off offers after it", under the message's name. */
const OffersOff = ({ step }: { step: DripStepReport }) =>
  step.stoppedOffers > 0 ? (
    <p className="text-xs text-amber-700">
      {formatCount(step.stoppedOffers)} turned off offers after it
    </p>
  ) : null;

/**
 * A started drip's numbers: who joined, where people are now, how each
 * message did, and why some stopped early.
 */
export function DripResults({
  report,
  onShowPeople
}: {
  report: DripReport;
  onShowPeople: (status: DripContactStatus, stopReason?: string) => void;
}) {
  const [openStep, setOpenStep] = useState<number | null>(null);
  const totals = report.drip.contacts;
  const timezone = report.drip.sendWindow?.timezone;
  const joined = report.joined;
  // How people joined matters once they can join on their own.
  const joinedSub =
    joinedBreakdown(report.drip, joined) || "Everyone who has joined so far";
  const hasTagGoal = (report.drip.stopTags?.length || 0) > 0;
  const hasOrderGoal = Boolean(report.drip.stopOnOrder);
  const goal = (hasTagGoal || hasOrderGoal) && report.goal ? report.goal : null;
  // Opens the people who reached the goal: one reason, or all who stopped.
  const goalReason =
    hasTagGoal && hasOrderGoal ? "" : hasOrderGoal ? "ordered" : "goal_reached";
  const revenue = report.revenue ?? null;
  const revenueValue = !revenue
    ? ""
    : revenue.orders === 0
      ? "No orders yet"
      : [
          `${formatCount(revenue.orders)} ${revenue.orders === 1 ? "order" : "orders"}`,
          ...revenue.totals.map((total) =>
            formatOrderTotal(total.amount, total.currency || undefined)
          )
        ].join(" · ");
  const tileCount = 3 + (goal ? 1 : 0) + (revenue ? 1 : 0);
  const waiting = (
    Object.entries(report.waiting || {}) as Array<[DripWaitingReason, number]>
  ).filter(([reason, count]) => count > 0 && DRIP_WAITING_TEXT[reason]);
  const where = (report.waitingByStep || []).filter((row) => row.count > 0);
  const stoppedEarly = report.stopReasons
    .filter((reason) => reason.count > 0 && !isGoal(reason))
    .sort((a, b) => b.count - a.count);

  return (
    <div className="space-y-5">
      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          tileCount === 5
            ? "lg:grid-cols-5"
            : tileCount === 4
              ? "lg:grid-cols-4"
              : "lg:grid-cols-3"
        )}
      >
        <Tile
          label="Joined"
          value={joined?.total ?? totals.total}
          sub={joinedSub}
          icon={Users}
        />
        <Tile
          label="In progress"
          value={totals.active}
          sub="Still getting messages"
          icon={Clock}
          onClick={() => onShowPeople("active")}
        />
        <Tile
          label="Finished"
          value={totals.completed}
          sub="Got every message"
          icon={CheckCircle2}
          onClick={() => onShowPeople("completed")}
        />
        {goal && (
          <Tile
            label="Reached the goal"
            value={goal.reached}
            sub={`${goal.rate}% of everyone who joined`}
            extra={
              hasTagGoal && hasOrderGoal
                ? `${formatCount(goal.byOrder ?? 0)} by ordering`
                : undefined
            }
            icon={Target}
            onClick={() => onShowPeople("stopped", goalReason)}
          />
        )}
        {revenue && (
          <Tile
            label="Store sales"
            value={revenueValue}
            sub={`Orders people placed after getting this drip, up to ${revenue.windowDays || 7} days after they left it. Cancelled orders don't count.`}
            icon={ShoppingBag}
          />
        )}
      </div>

      {(report.waitingByStep || waiting.length > 0) && (
        <section className="rounded-lg bg-white shadow-xs">
          <div className="border-b p-4">
            <h2 className="font-heading text-lg font-semibold">
              Where people are now
            </h2>
          </div>
          {!report.waitingByStep ? null : where.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Nobody is waiting for a message right now.
            </p>
          ) : (
            <ul className="divide-y">
              {where.map((row) => (
                <li key={row.step}>
                  <button
                    type="button"
                    onClick={() => onShowPeople("active")}
                    className="flex w-full cursor-pointer flex-col gap-0.5 px-4 py-3 text-left text-sm hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span>
                      <span className="font-semibold tabular-nums">
                        {formatCount(row.count)}
                      </span>{" "}
                      waiting for message {row.step}
                    </span>
                    {row.nextAt && (
                      <span className="text-xs text-muted-foreground">
                        First one {formatDripTime(row.nextAt, timezone)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {waiting.length > 0 && (
            <div
              className={cn(
                "flex flex-wrap items-center gap-2 p-4 text-sm",
                report.waitingByStep && "border-t"
              )}
            >
              <span className="text-muted-foreground">Held right now:</span>
              {waiting.map(([reason, count]) => (
                <span
                  key={reason}
                  className="rounded-full bg-muted px-2.5 py-1 text-xs"
                >
                  {formatCount(count)} · {DRIP_WAITING_TEXT[reason]}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="rounded-lg bg-white shadow-xs">
        <div className="border-b p-4">
          <h2 className="font-heading text-lg font-semibold">
            How each message did
          </h2>
        </div>
        {report.steps.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No messages yet.
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Message</th>
                    <th className="px-3 py-3 text-right font-medium">Sent</th>
                    <th className="px-3 py-3 text-right font-medium">Read</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Replied
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      Didn&apos;t arrive
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.steps.map((step) => {
                    const details = stepDetails(step);
                    const open = openStep === step.step;
                    return (
                      <Fragment key={step.step}>
                        <tr className="border-b last:border-0">
                          <td className="max-w-72 px-4 py-3">
                            <p className="font-medium">Message {step.step}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {humanizeTemplateName(step.templateName)}
                            </p>
                            <OffersOff step={step} />
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {formatCount(step.sent)}
                          </td>
                          {(["read", "replied"] as const).map((key) => (
                            <td
                              key={key}
                              className="px-3 py-3 text-right tabular-nums"
                            >
                              {formatCount(step[key])}
                              {step.sent > 0 && (
                                <span className="block text-[11px] text-muted-foreground">
                                  {formatPercent(step[key], step.sent)}
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-right tabular-nums">
                            {details.length ? (
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() =>
                                  setOpenStep(open ? null : step.step)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
                              >
                                {formatCount(didNotArrive(step))}
                                <ChevronDown
                                  className={cn(
                                    "size-3.5 transition",
                                    open && "rotate-180"
                                  )}
                                />
                              </button>
                            ) : (
                              formatCount(didNotArrive(step))
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b bg-muted/30">
                            <td
                              colSpan={5}
                              className="space-y-1 px-4 py-3 text-xs text-muted-foreground"
                            >
                              {details.map((line) => (
                                <p key={line}>{line}</p>
                              ))}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y md:hidden">
              {report.steps.map((step) => {
                const details = stepDetails(step);
                const open = openStep === step.step;
                return (
                  <li key={step.step} className="space-y-2 p-4">
                    <p className="text-sm">
                      <span className="font-medium">Message {step.step}</span>{" "}
                      <span className="text-muted-foreground">
                        · {humanizeTemplateName(step.templateName)}
                      </span>
                    </p>
                    <OffersOff step={step} />
                    <dl className="grid grid-cols-3 gap-2 text-xs">
                      {(
                        [
                          ["Sent", step.sent, null],
                          ["Read", step.read, step.sent],
                          ["Replied", step.replied, step.sent]
                        ] as const
                      ).map(([label, value, of]) => (
                        <div key={label} className="rounded-md bg-muted/40 p-2">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="text-sm font-semibold tabular-nums">
                            {formatCount(value)}
                            {of ? (
                              <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                                {formatPercent(value, of)}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {details.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenStep(open ? null : step.step)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary"
                      >
                        Didn&apos;t arrive: {formatCount(didNotArrive(step))}
                        <ChevronDown
                          className={cn(
                            "size-3.5 transition",
                            open && "rotate-180"
                          )}
                        />
                      </button>
                    )}
                    {open &&
                      details.map((line) => (
                        <p key={line} className="text-xs text-muted-foreground">
                          {line}
                        </p>
                      ))}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {stoppedEarly.length > 0 && (
        <section className="rounded-lg bg-white shadow-xs">
          <div className="border-b p-4">
            <h2 className="font-heading text-lg font-semibold">
              Stopped early
            </h2>
          </div>
          <ul className="divide-y">
            {stoppedEarly.map((reason) => (
              <li key={reason.reason}>
                <button
                  type="button"
                  onClick={() => onShowPeople("stopped", reason.reason)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left text-sm hover:bg-muted/40"
                >
                  <span>{reason.text || "Other reason"}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatCount(reason.count)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
