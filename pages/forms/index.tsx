"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ClipboardList, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { listForms } from "@/client-api/functions/forms";
import { LockedButton, PermissionGate } from "@/components/common/NoAccess";
import {
  FormsPlanGate,
  FormStatusChips,
  ReadyMadePicker
} from "@/components/forms/FormParts";
import { QueryErrorState } from "@/components/shared/QueryErrorState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import { answersLine, usedByLine } from "@/lib/forms";
import { useOrganizationStore } from "@/stores/organizationStore";

const MANAGE_REASON = "You need Templates → Manage access to make forms.";

function FormsList() {
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { can } = useCurrentMembership();
  const canManage = can("templates:manage");
  const [isNewOpen, setIsNewOpen] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["forms", organizationId],
    queryFn: () => listForms(),
    enabled: Boolean(organizationId),
    refetchOnMount: "always"
  });
  const forms = data?.data.forms || [];
  const isAllowed = data?.data.enabledForPlan;

  const newButton = canManage ? (
    <Button onClick={() => setIsNewOpen(true)}>
      <Plus className="size-4" />
      New form
    </Button>
  ) : (
    <LockedButton reason={MANAGE_REASON}>
      <Plus className="size-4" />
      New form
    </LockedButton>
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-semibold">Forms</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Short forms customers fill in inside WhatsApp. The answers are
              saved on the contact.
            </p>
          </div>
          {isAllowed && forms.length > 0 && newButton}
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : isError || !data ? (
          <QueryErrorState message="Forms couldn't be loaded." />
        ) : !isAllowed ? (
          <FormsPlanGate />
        ) : forms.length === 0 ? (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">
              Start with a ready-made form
            </h2>
            {canManage ? (
              <ReadyMadePicker />
            ) : (
              <p className="text-sm text-muted-foreground">
                No forms yet. {MANAGE_REASON}
              </p>
            )}
          </section>
        ) : (
          <ul className="divide-y overflow-hidden rounded-lg border bg-white shadow-xs">
            {forms.map((form) => (
              <li key={form.id}>
                <Link
                  href={`/forms/${form.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-muted/50"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <ClipboardList className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate font-medium">{form.name}</span>
                      <FormStatusChips form={form} />
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {[answersLine(form), usedByLine(form)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={isNewOpen} onOpenChange={setIsNewOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New form</DialogTitle>
            <DialogDescription>
              Start from a ready-made form and change anything.
            </DialogDescription>
          </DialogHeader>
          <ReadyMadePicker />
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

export default function FormsPage() {
  return (
    <PermissionGate permission="templates:view" feature="Forms">
      <FormsList />
    </PermissionGate>
  );
}
