import {
  Copy,
  Edit3,
  Eye,
  ImagePlus,
  Megaphone,
  MoreHorizontal,
  Trash2
} from "lucide-react";
import { useRef, useState } from "react";

import { MessageTemplate } from "@/client-api/types/templates.type";
import {
  TemplateCategoryBadge,
  TemplateStatusBadge
} from "@/components/shared/StatusBadges";
import {
  templateBodyText,
  templateKind
} from "@/components/templates/TemplatePickerList";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { StoreUseBadge } from "@/components/templates/StoreUseBadge";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import { formatLanguage, formatRelative } from "@/lib/displayFormat";
import { templateStatusHint } from "@/lib/statusPresentation";
import { templateHealthDot, templateHealthLine } from "@/lib/templateHealth";
import { templateRejection } from "@/lib/templateRejection";
import { cn } from "@/lib/utils";
import { templateNeedsMedia } from "./templateUtils";

export interface TemplateRowActions {
  onOpen: (template: MessageTemplate) => void;
  onDelete: (template: MessageTemplate) => void;
  onDuplicate: (template: MessageTemplate) => void;
  onUseInBroadcast?: (template: MessageTemplate) => void;
  onLinkMedia?: (template: MessageTemplate) => void;
}

interface TemplatesTableProps extends TemplateRowActions {
  templates: MessageTemplate[];
  isLoading: boolean;
  deletingId?: string | null;
  // View-only members see the list but none of the edit/delete actions.
  canManage?: boolean;
  /** The Store messages a template sends ("Used by Store"). */
  storeUsesFor?: (template: MessageTemplate) => string[];
}

const isDraft = (template: MessageTemplate) =>
  template.source === "draft" || template.status.toUpperCase() === "DRAFT";

/** Green, amber or red: how Meta sees this template (safe sending 1). */
function QualityDot({ template }: { template: MessageTemplate }) {
  const tone = templateHealthDot(template);
  if (!tone) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn("inline-block size-2 shrink-0 rounded-full", tone.dot)}
          aria-label={`Meta's rating: ${tone.label}`}
        />
      </TooltipTrigger>
      <TooltipContent>Meta&apos;s rating: {tone.label}</TooltipContent>
    </Tooltip>
  );
}

/** The plain line under the name when people block or report it. */
function HealthLine({ template }: { template: MessageTemplate }) {
  const line = templateHealthLine(template.health);
  if (!line) return null;
  return (
    <p
      className={cn(
        "mt-0.5 text-xs leading-4",
        template.health?.state === "low" ? "text-amber-800" : "text-red-800"
      )}
    >
      {line}
    </p>
  );
}

function StatusCell({ template }: { template: MessageTemplate }) {
  const needsMedia = templateNeedsMedia(template);
  // Why Meta rejected it (or why a draft's submit failed), in its words.
  const rejection = needsMedia ? null : templateRejection(template);
  const rejectionLine = rejection?.reason || rejection?.recommendation;
  const hint = needsMedia
    ? "Link a media file before sending"
    : template.health?.text
      ? ""
      : templateStatusHint(template.status);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <TemplateStatusBadge
          status={needsMedia ? "ACTION_REQUIRED" : template.status}
        />
        <QualityDot template={template} />
      </div>
      {rejectionLine ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <p className="line-clamp-2 max-w-56 cursor-default text-xs leading-4 text-muted-foreground">
              {rejectionLine}
            </p>
          </TooltipTrigger>
          <TooltipContent className="max-w-sm">{rejectionLine}</TooltipContent>
        </Tooltip>
      ) : (
        hint &&
        !isDraft(template) && (
          <p className="max-w-56 text-xs leading-4 text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function RowMenu({
  template,
  canManage,
  actions,
  onPreview
}: {
  template: MessageTemplate;
  canManage: boolean;
  actions: TemplateRowActions;
  onPreview: (template: MessageTemplate) => void;
}) {
  const draft = isDraft(template);
  const isApproved = template.status.toUpperCase() === "APPROVED";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Actions for ${template.name}`}
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onClick={(event) => event.stopPropagation()}
      >
        <DropdownMenuItem onSelect={() => onPreview(template)}>
          <Eye className="size-4" />
          Preview
        </DropdownMenuItem>
        {isApproved && actions.onUseInBroadcast && (
          <DropdownMenuItem
            onSelect={() => actions.onUseInBroadcast?.(template)}
          >
            <Megaphone className="size-4" />
            Use in broadcast
          </DropdownMenuItem>
        )}
        {canManage && templateNeedsMedia(template) && actions.onLinkMedia && (
          <DropdownMenuItem onSelect={() => actions.onLinkMedia?.(template)}>
            <ImagePlus className="size-4" />
            Link media
          </DropdownMenuItem>
        )}
        {canManage && (
          <>
            <DropdownMenuItem onSelect={() => actions.onOpen(template)}>
              <Edit3 className="size-4" />
              {draft ? "Continue editing" : "Edit"}
            </DropdownMenuItem>
            {!draft && (
              <DropdownMenuItem onSelect={() => actions.onDuplicate(template)}>
                <Copy className="size-4" />
                Duplicate
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onSelect={() => actions.onDelete(template)}
            >
              <Trash2 className="size-4" />
              {draft ? "Delete draft" : "Delete"}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TypeLabel({ template }: { template: MessageTemplate }) {
  const kind = templateKind(template);
  const Icon = kind.icon;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Icon className="size-3.5" />
      {kind.label}
    </span>
  );
}

export default function TemplatesTable({
  templates,
  isLoading,
  deletingId,
  canManage = true,
  storeUsesFor,
  ...actions
}: TemplatesTableProps) {
  const [previewTemplate, setPreviewTemplate] =
    useState<MessageTemplate | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mobile: tap-and-hold a card to preview it.
  const pressHandlers = (template: MessageTemplate) => ({
    onTouchStart: () => {
      pressTimer.current = setTimeout(() => setPreviewTemplate(template), 450);
    },
    onTouchEnd: () => pressTimer.current && clearTimeout(pressTimer.current),
    onTouchMove: () => pressTimer.current && clearTimeout(pressTimer.current)
  });

  if (isLoading) {
    return (
      <div className="space-y-3 rounded-lg bg-white p-4 shadow-xs">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-14" />
        ))}
      </div>
    );
  }

  return (
    <>
      <div className="hidden rounded-lg bg-white shadow-xs md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-4 py-3 font-medium">Template</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Language</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="w-12 px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {templates.map((template) => {
              const id =
                template.source === "draft"
                  ? template._id
                  : template.templateId;
              return (
                <tr
                  key={`${template.source}-${id}`}
                  onClick={() => actions.onOpen(template)}
                  {...pressHandlers(template)}
                  className={cn(
                    "cursor-pointer border-b transition last:border-0 hover:bg-muted/40",
                    deletingId === id && "opacity-50"
                  )}
                >
                  <td className="max-w-80 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate font-medium">{template.name}</p>
                      <StoreUseBadge uses={storeUsesFor?.(template) || []} />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {templateBodyText(template)}
                    </p>
                    <HealthLine template={template} />
                  </td>
                  <td className="px-4 py-3">
                    <TemplateCategoryBadge category={template.category} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusCell template={template} />
                  </td>
                  <td className="px-4 py-3">
                    <TypeLabel template={template} />
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatLanguage(template.language)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatRelative(template.updatedAt || template.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <RowMenu
                      template={template}
                      canManage={canManage}
                      actions={actions}
                      onPreview={setPreviewTemplate}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {templates.map((template) => {
          const id =
            template.source === "draft" ? template._id : template.templateId;
          return (
            <li
              key={`${template.source}-${id}`}
              onClick={() => actions.onOpen(template)}
              {...pressHandlers(template)}
              className="space-y-2 rounded-lg bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-medium">{template.name}</p>
                    <StoreUseBadge uses={storeUsesFor?.(template) || []} />
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {templateBodyText(template)}
                  </p>
                  <HealthLine template={template} />
                </div>
                <RowMenu
                  template={template}
                  canManage={canManage}
                  actions={actions}
                  onPreview={setPreviewTemplate}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <TemplateCategoryBadge category={template.category} />
                <TypeLabel template={template} />
                <span className="text-xs text-muted-foreground">
                  {formatRelative(template.updatedAt || template.createdAt)}
                </span>
              </div>
              <StatusCell template={template} />
            </li>
          );
        })}
      </ul>

      <Dialog
        open={Boolean(previewTemplate)}
        onOpenChange={(open) => !open && setPreviewTemplate(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{previewTemplate?.name}</DialogTitle>
          </DialogHeader>
          {previewTemplate && (
            <WhatsAppPreview components={previewTemplate.components} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
