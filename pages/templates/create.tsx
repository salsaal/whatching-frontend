import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/router";

import {
  getAllTemplates,
  getDraftTemplateById,
  getTemplateById
} from "@/client-api/functions/templates";
import TemplateCreateForm from "@/components/templates/TemplateCreateForm";
import { mapDraftToTemplate } from "@/components/templates/templateUtils";
import { DetailLoadingSkeleton } from "@/components/ui/loading-skeletons";
import AppLayout from "@/layouts/AppLayout";
import { PermissionGate } from "@/components/common/NoAccess";
import { useOrganizationStore } from "@/stores/organizationStore";

function CreateTemplatePageContent() {
  const router = useRouter();
  // ?duplicate=<id>[&source=draft] prefills a new template from that one.
  // ?translate=<id> starts a translation: the same name and category in
  // another language.
  const translateId =
    typeof router.query.translate === "string" ? router.query.translate : "";
  const duplicateId =
    typeof router.query.duplicate === "string"
      ? router.query.duplicate
      : translateId;
  const source = router.query.source === "draft" ? "draft" : "meta";
  const activeOrgId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );

  const { data: duplicateOf, isLoading } = useQuery({
    queryKey: ["template-detail", source, duplicateId],
    queryFn: async () =>
      source === "draft"
        ? mapDraftToTemplate(
            (await getDraftTemplateById(duplicateId)).data.draft
          )
        : {
            ...(await getTemplateById(duplicateId)).data.template,
            source: "meta" as const
          },
    enabled: Boolean(duplicateId),
    // A duplicate starts from the latest saved version.
    refetchOnMount: "always"
  });
  // The languages the name already has, left out of a translation's picker.
  const { data: allTemplates } = useQuery({
    queryKey: ["templates", activeOrgId],
    queryFn: () => getAllTemplates(),
    enabled: Boolean(translateId && activeOrgId)
  });
  const usedLanguages = duplicateOf
    ? Array.from(
        new Set([
          duplicateOf.language,
          ...(allTemplates?.data.templates || [])
            .filter((template) => template.name === duplicateOf.name)
            .map((template) => template.language)
        ])
      )
    : [];

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl">
        {duplicateId && isLoading ? (
          <DetailLoadingSkeleton className="min-h-80" />
        ) : (
          // "Create another" adds ?fresh=…, which remounts a clean form.
          // (Not keyed by the whole URL: category/language live there too.)
          <TemplateCreateForm
            key={`${router.query.fresh || ""}:${duplicateId}:${translateId ? "t" : "d"}`}
            duplicateOf={translateId ? null : duplicateOf || null}
            translationOf={translateId ? duplicateOf || null : null}
            usedLanguages={usedLanguages}
          />
        )}
      </div>
    </AppLayout>
  );
}

export default function CreateTemplatePage() {
  return (
    <PermissionGate permission="templates:manage" feature="template creation">
      <CreateTemplatePageContent />
    </PermissionGate>
  );
}
