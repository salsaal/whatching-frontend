"use client";

import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";

import {
  getDraftTemplateById,
  getTemplateById,
  getTemplateUsage
} from "@/client-api/functions/templates";
import TemplateCreateForm from "@/components/templates/TemplateCreateForm";
import { mapDraftToTemplate } from "@/components/templates/templateUtils";
import { DetailLoadingSkeleton } from "@/components/ui/loading-skeletons";
import { useStore } from "@/hooks/useStore";
import AppLayout from "@/layouts/AppLayout";
import { storeTemplateUses } from "@/lib/storePage";
import { PermissionGate } from "@/components/common/NoAccess";

function TemplateDetailPageContent() {
  const router = useRouter();
  const templateId = router.query.templateId as string | undefined;
  const source = router.query.source === "draft" ? "draft" : "meta";

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["template-detail", source, templateId],
    queryFn: async () => {
      if (!templateId) throw new Error("Missing template id");

      if (source === "draft") {
        const res = await getDraftTemplateById(templateId);
        return mapDraftToTemplate(res.data.draft);
      }

      const res = await getTemplateById(templateId);
      return {
        ...res.data.template,
        source: "meta" as const
      };
    },
    enabled: Boolean(templateId),
    // Always read again: an edit saved elsewhere must never reopen stale
    // (Save would send the old content back).
    refetchOnMount: "always",
    retry: false
  });
  // What sends it: shown as "Used in", and asked before saving an edit.
  const usageTemplateId = source === "meta" ? data?.templateId : undefined;
  const { data: usage } = useQuery({
    queryKey: ["template-usage", usageTemplateId],
    queryFn: async () =>
      (await getTemplateUsage(usageTemplateId as string)).data.usage,
    enabled: Boolean(usageTemplateId),
    refetchOnMount: "always",
    retry: false
  });
  const storeConnection = useStore().data?.data.connection;
  const storeUses =
    data && source === "meta"
      ? storeTemplateUses(storeConnection, data.name, data.language)
      : [];

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl">
        {isError ? (
          <section className="space-y-3 rounded-lg bg-white p-6 shadow-xs">
            <h1 className="font-heading text-xl font-semibold">
              This template can&apos;t be opened
            </h1>
            <p className="text-sm text-muted-foreground">
              {(error as AxiosError<{ message?: string }>)?.response?.data
                ?.message ||
                "It may have been deleted, or it belongs to another workspace."}
            </p>
            <Link
              href="/templates"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              <ArrowLeft className="size-4" />
              Back to templates
            </Link>
          </section>
        ) : isLoading || !data ? (
          <DetailLoadingSkeleton className="min-h-80" />
        ) : (
          <TemplateCreateForm
            initialTemplate={data}
            editKind={source}
            storeUses={storeUses}
            usage={usage || null}
          />
        )}
      </div>
    </AppLayout>
  );
}

export default function TemplateDetailPage() {
  return (
    <PermissionGate permission="templates:manage" feature="template editing">
      <TemplateDetailPageContent />
    </PermissionGate>
  );
}
