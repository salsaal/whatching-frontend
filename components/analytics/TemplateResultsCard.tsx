import { Download } from "lucide-react";

import type { TemplateResult } from "@/client-api/types/analytics.type";
import { TemplateInsightsPrompt } from "@/components/analytics/TemplateInsightsPrompt";
import { TemplateCategoryBadge } from "@/components/shared/StatusBadges";
import { Button } from "@/components/ui/button";
import { formatCount, formatPercent } from "@/lib/displayFormat";
import { downloadCsv } from "@/lib/exportCsv";

const templateName = (row: TemplateResult) => row.name || "Deleted template";

/** A share of sent; a dash when nothing was sent yet (all held, say). */
const share = (value: number | null, row: TemplateResult) =>
  value === null || row.sent === 0 ? "–" : formatPercent(value, row.sent);

/** The table as a CSV file: counts, not shares. */
const downloadRows = (rows: TemplateResult[]) =>
  downloadCsv(
    "template-results.csv",
    [
      "Template",
      "Category",
      "Language",
      "Sent",
      "Delivered",
      "Read",
      "Replied",
      "Clicks",
      "Failed",
      "Waiting for a retry"
    ],
    rows.map((row) => [
      templateName(row),
      row.category || "",
      row.language || "",
      row.sent,
      row.delivered,
      row.read,
      row.replied ?? "",
      row.clicks ?? "",
      row.failed,
      row.held
    ])
  );

/** Failed and held, when there are any: "373 failed · 1,028 waiting". */
const notSent = (row: TemplateResult) =>
  [
    row.failed > 0 ? `${formatCount(row.failed)} failed` : null,
    row.held > 0 ? `${formatCount(row.held)} waiting for a retry` : null
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * How each template did in the period, from our own messages (broadcasts,
 * drips and single sends). Shares are of messages sent, as on the latest
 * broadcast. Replies hide above the backend's limit; clicks show only
 * where Meta counts them.
 */
export function TemplateResultsCard({
  rows,
  canTurnOnClicks
}: {
  rows: TemplateResult[];
  /** Owners and admins may switch on Meta's click counting. */
  canTurnOnClicks: boolean;
}) {
  const showReplies = rows.some((row) => row.replied !== null);
  const showClicks = rows.some((row) => row.clicks !== null);

  return (
    <section className="rounded-lg border bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">Templates</h2>
        {rows.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="-mt-1 shrink-0"
            onClick={() => downloadRows(rows)}
          >
            <Download className="size-4" />
            Download
          </Button>
        )}
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Every template message in this period, from broadcasts, drips and single
        sends. Shares are of messages sent.
      </p>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-sm bg-muted/50 p-5 text-center text-sm text-muted-foreground">
          No template messages in this period.
        </div>
      ) : (
        <>
          <ul className="mt-3 divide-y md:hidden">
            {rows.map((row) => (
              <li key={row.templateId} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="max-w-full font-medium break-words">
                    {templateName(row)}
                  </span>
                  {row.category && (
                    <TemplateCategoryBadge category={row.category} />
                  )}
                </div>
                <p className="text-sm tabular-nums">
                  {formatCount(row.sent)} sent
                  {row.sent > 0 &&
                    ` · ${share(row.delivered, row)} delivered · ${share(row.read, row)} read`}
                  {row.sent > 0 &&
                    row.replied !== null &&
                    ` · ${share(row.replied, row)} replied`}
                  {row.clicks !== null &&
                    ` · ${formatCount(row.clicks)} ${row.clicks === 1 ? "click" : "clicks"}`}
                </p>
                {notSent(row) && (
                  <p className="text-xs text-muted-foreground">
                    {notSent(row)}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">Template</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Sent</th>
                  <th className="py-2.5 pr-3 text-right font-medium">
                    Delivered
                  </th>
                  <th className="py-2.5 pr-3 text-right font-medium">Read</th>
                  {showReplies && (
                    <th className="py-2.5 pr-3 text-right font-medium">
                      Replied
                    </th>
                  )}
                  {showClicks && (
                    <th className="py-2.5 pr-3 text-right font-medium">
                      Clicks
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.templateId} className="border-t align-top">
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="max-w-full font-medium break-words">
                          {templateName(row)}
                        </span>
                        {row.category && (
                          <TemplateCategoryBadge category={row.category} />
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {formatCount(row.sent)}
                      {notSent(row) && (
                        <p className="text-xs text-muted-foreground">
                          {notSent(row)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {share(row.delivered, row)}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {share(row.read, row)}
                    </td>
                    {showReplies && (
                      <td className="py-3 pr-3 text-right tabular-nums">
                        {share(row.replied, row)}
                      </td>
                    )}
                    {showClicks && (
                      <td className="py-3 pr-3 text-right tabular-nums">
                        {row.clicks === null ? "–" : formatCount(row.clicks)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {canTurnOnClicks && <TemplateInsightsPrompt />}
    </section>
  );
}
