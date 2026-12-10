import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Download } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import {
  exportFormAnswers,
  listFormAnswers
} from "@/client-api/functions/forms";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatWhen } from "@/lib/displayFormat";
import { useOrganizationStore } from "@/stores/organizationStore";

/**
 * The Answers tab: who filled the form in and what they said, newest
 * first, 50 at a time, and every answer as a CSV file.
 */
export function FormAnswers({ formId }: { formId: string }) {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const answers = useInfiniteQuery({
    queryKey: ["form-answers", organizationId, formId],
    queryFn: ({ pageParam }) => listFormAnswers(formId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) =>
      last.data.hasMore ? last.data.nextCursor : undefined,
    enabled: Boolean(organizationId && formId),
    refetchOnMount: "always"
  });

  const { mutate: download, isPending: isDownloading } = useMutation({
    mutationFn: () => exportFormAnswers(formId),
    meta: { showToast: false },
    onSuccess: ({ blob, filename }) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message || "The answers couldn't be downloaded."
      )
  });

  if (answers.isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }
  if (answers.isError || !answers.data) {
    return <QueryErrorState message="The answers couldn't be loaded." />;
  }

  const fields = answers.data.pages[0]?.data.form.fields || [];
  const rows = answers.data.pages.flatMap((page) => page.data.responses);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {rows.length
            ? "Newest first. Each answer is also saved on the contact."
            : "No answers yet. They show here when someone fills in the form."}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={!rows.length}
          isLoading={isDownloading}
          onClick={() => download()}
        >
          <Download className="size-4" />
          Download CSV
        </Button>
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium whitespace-nowrap">
                  Received
                </th>
                <th className="px-3 py-2 font-medium">Contact</th>
                {fields.map((field) => (
                  <th key={field.key} className="px-3 py-2 font-medium">
                    {field.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const byKey = new Map(
                  row.answers.map((answer) => [answer.key, answer.value])
                );
                return (
                  <tr key={row.id} className="border-b align-top last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                      {formatWhen(row.receivedAt)}
                    </td>
                    <td className="px-3 py-2">
                      {row.contact ? (
                        <Link
                          href={`/conversations?contact=${row.contact.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {row.contact.name}
                        </Link>
                      ) : (
                        "–"
                      )}
                      {row.contact?.phone && (
                        <span className="block text-xs text-muted-foreground">
                          {row.contact.phone}
                        </span>
                      )}
                    </td>
                    {fields.map((field) => {
                      const value = byKey.get(field.key);
                      return (
                        <td
                          key={field.key}
                          className="min-w-32 px-3 py-2 whitespace-pre-wrap break-words"
                        >
                          {value?.trim() ? value : "–"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {answers.hasNextPage && (
        <Button
          variant="outline"
          size="sm"
          isLoading={answers.isFetchingNextPage}
          onClick={() => answers.fetchNextPage()}
        >
          Show more
        </Button>
      )}
    </div>
  );
}
