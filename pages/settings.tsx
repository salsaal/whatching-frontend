"use client";

import {
  ChevronRight,
  CreditCard,
  Instagram,
  KeyRound,
  LifeBuoy,
  Loader2,
  Phone,
  Settings,
  SlidersHorizontal,
  Store,
  Trash2,
  UserRound,
  UsersRound,
  Zap
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";

import { deleteOrganization } from "@/client-api/functions/organizations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import { shopifyCancelledOnDelete } from "@/lib/shopifyBilling";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";
import { useStore } from "@/hooks/useStore";

const settingsLinks: Array<{
  href: string;
  title: string;
  description: string;
  icon: typeof Settings;
  ownerOnly: boolean;
  /** Owners and admins, not agents. */
  ownerOrAdminOnly?: boolean;
  permission?: string;
  /** Shown only when the store backend answers (as in the sidebar). */
  needsStore?: boolean;
}> = [
  {
    href: "/settings/general",
    title: "General",
    description: "Business name and timezone.",
    icon: SlidersHorizontal,
    ownerOnly: false
  },
  {
    href: "/overview#whatsapp-numbers",
    title: "WhatsApp numbers",
    description: "Connect, rename and choose the default number.",
    icon: Phone,
    ownerOnly: false,
    permission: "whatsapp_numbers:view"
  },
  {
    href: "/instagram",
    title: "Instagram",
    description: "Connect your Instagram account and its replies.",
    icon: Instagram,
    ownerOnly: false
  },
  {
    href: "/store",
    title: "Store",
    description: "Your Shopify or WooCommerce store and its messages.",
    icon: Store,
    ownerOnly: false,
    needsStore: true
  },
  {
    href: "/settings/agents",
    title: "Agents & permissions",
    description: "Invite staff, manage roles, and assign inbox access.",
    icon: UsersRound,
    ownerOnly: false
  },
  {
    href: "/settings/quick-replies",
    title: "Quick replies",
    description: "Saved answers your team can use in any chat by typing /.",
    icon: Zap,
    ownerOnly: false,
    permission: "conversations:view"
  },
  {
    href: "/settings/billing",
    title: "Plan & billing",
    description: "Your plan, what you pay and your invoices.",
    icon: CreditCard,
    ownerOnly: true
  },
  {
    href: "/settings/api-keys",
    title: "API keys",
    description: "Send messages and login codes from your website or app.",
    icon: KeyRound,
    ownerOnly: false,
    ownerOrAdminOnly: true
  },
  {
    href: "/settings/help",
    title: "Help & support",
    description:
      "Create support tickets and track requests for this workspace.",
    icon: LifeBuoy,
    ownerOnly: false
  },
  {
    href: "/account",
    title: "Your profile",
    description: "Your details, your workspaces and your password.",
    icon: UserRound,
    ownerOnly: false
  }
];

export default function SettingsPage() {
  const router = useRouter();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const clearOrganizations = useOrganizationStore(
    (state) => state.clearOrganizations
  );
  const queryClient = useQueryClient();
  const { isOwner, isOwnerOrAdmin, can } = useCurrentMembership();
  const { isAvailable: isStoreAvailable } = useStore();
  const visibleSettingsLinks = settingsLinks.filter(
    (item) =>
      (!item.needsStore || isStoreAvailable) &&
      (!item.ownerOnly || isOwner) &&
      (!item.ownerOrAdminOnly || isOwnerOrAdmin) &&
      (!item.permission || can(item.permission))
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const { mutate: deleteOrg, isPending: isDeleting } = useMutation({
    mutationFn: deleteOrganization,
    // Both toasts below are more specific than the raw API response, so
    // suppress the global MutationCache's generic success/error toast
    // (pages/_app.tsx) to avoid showing two toasts for one action.
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Workspace deleted.");
      // The workspaces list and switcher must not offer the deleted one.
      void queryClient.invalidateQueries({ queryKey: ["organizations"] });
      clearOrganizations();
      router.push("/workspaces");
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(
        error.response?.data?.message ||
          "Workspace could not be deleted. Cancel active subscriptions first."
      );
    }
  });

  const normalizedConfirmation = confirmation.trim().toLowerCase();
  const confirmationMatches =
    Boolean(normalizedConfirmation) &&
    [activeOrganization?.name, activeOrganization?.slug]
      .filter(Boolean)
      .some((value) => value?.trim().toLowerCase() === normalizedConfirmation);

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-lg bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-sm bg-primary/10 text-primary">
              <Settings className="size-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-primary">Settings</p>
              <h1 className="font-heading text-3xl font-semibold">
                Workspace settings
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Numbers, team, billing and support.
              </p>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-lg bg-white shadow-xs">
          {visibleSettingsLinks.map((item, index) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-4 p-4 transition hover:bg-muted/50",
                  index > 0 && "border-t"
                )}
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium">{item.title}</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {item.description}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            );
          })}
        </section>

        {isOwner && (
          <section className="rounded-lg border border-destructive/25 bg-destructive/5 p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-destructive">
              Danger zone
            </p>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-destructive/10 text-destructive">
                  <Trash2 className="size-5" />
                </div>
                <div>
                  <p className="font-medium text-destructive">
                    Delete workspace
                  </p>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    This permanently deletes subscribers, conversations,
                    messages, broadcasts, media, flows, Instagram automation,
                    team access, and settings. Active subscriptions must be
                    cancelled first.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="destructive"
                className="shrink-0 cursor-pointer"
                tooltip="Permanently delete this workspace and its data"
                onClick={() => {
                  setConfirmation("");
                  setDeleteOpen(true);
                }}
              >
                Delete workspace
              </Button>
            </div>
          </section>
        )}
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this workspace?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Type the workspace name to confirm. If a
              plan is active, cancel it from Plan & billing first.
              {shopifyCancelledOnDelete(activeOrganization) &&
                " Your Shopify subscription will be cancelled."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-confirmation">
              Type {activeOrganization?.name}
            </Label>
            <Input
              id="delete-confirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder={activeOrganization?.name || "Workspace name"}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={isDeleting || !confirmationMatches}
              onClick={(event) => {
                event.preventDefault();
                deleteOrg({ confirmation: confirmation.trim() });
              }}
            >
              {isDeleting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
