import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  ShoppingBag
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  checkStoreConnection,
  disconnectStore,
  getStoreStatuses
} from "@/client-api/functions/stores";
import { getAllTemplates } from "@/client-api/functions/templates";
import type {
  StoreCheckResponse,
  StoreConnection,
  StoreResponse
} from "@/client-api/types/stores.type";
import { StoreActivityTab } from "@/components/store/StoreActivityTab";
import { StoreAddonButton } from "@/components/store/StoreAddonButton";
import { StoreCartRemindersTab } from "@/components/store/StoreCartReminders";
import { StoreCheckNote } from "@/components/store/StoreCheckNote";
import { StoreOrderMessagesTab } from "@/components/store/StoreOrderMessagesTab";
import { useStoreOrdersPage } from "@/components/store/StoreOrdersTable";
import { StoreOverviewTab } from "@/components/store/StoreOverviewTab";
import { StoreSummaryRow } from "@/components/store/StoreSummaryRow";
import { StoreReadyMadeDialog } from "@/components/store/StoreReadyMadeDialog";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWhatsAppNumberContext } from "@/components/whatsapp/WhatsAppNumberSwitcher";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { storeQueryKey } from "@/hooks/useStore";
import { useStoreView } from "@/hooks/useStoreView";
import { formatRelative } from "@/lib/displayFormat";
import { badgeToneClass } from "@/lib/statusPresentation";
import {
  displayStoreUrl,
  humanizeStatus,
  storeErrorMessage,
  storeStatusPresentation,
  storeTemplateOptions
} from "@/lib/store";
import {
  shopifyCancelledByUnlinkText,
  shopifyManageUrl,
  shopifyUnlinkWarning
} from "@/lib/shopifyBilling";
import {
  cartRemindersMode,
  cartRemindersReady,
  hasStorePlugin,
  isCartReminderTemplate
} from "@/lib/storeCarts";
import {
  STORE_TABS,
  type StoreTab,
  lastCheckedAt,
  storeFeaturesOf,
  storePlatformLabel
} from "@/lib/storePage";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

type EndAction = "disconnect" | "reconnect";

// Disconnecting only ends the link: the app stays in Shopify admin.
const SHOPIFY_REMOVE_HELP =
  "The Whatching app stays in your Shopify admin. To remove it, in Shopify go to Settings › Apps and uninstall Whatching.";

/** The Whatching app in this store's Shopify admin. */
const shopifyAppUrl = (connection: StoreConnection) =>
  shopifyManageUrl({
    shopifyBilling: { shopDomain: displayStoreUrl(connection.storeUrl) }
  });

/** Disconnect, or Reconnect (disconnect, then the connect screen). */
function EndConnectionDialog({
  connection,
  action,
  onOpenChange
}: {
  connection: StoreConnection;
  action: EndAction | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const shopifyBilling = useOrganizationStore(
    (state) => state.activeOrganization?.shopifyBilling
  );
  // Disconnecting a Shopify store also cancels its Shopify subscription.
  const shopifyWarning =
    connection.platform === "shopify"
      ? shopifyUnlinkWarning(shopifyBilling)
      : null;
  const { mutate, isPending } = useMutation({
    mutationFn: () => disconnectStore(connection.id),
    meta: { showToast: false },
    onSuccess: async (response) => {
      const shopifyCancelled = shopifyCancelledByUnlinkText(
        response.data.shopifyBilling
      );
      if (action === "reconnect") {
        toast.success("Store removed. Connect it again below.", {
          description: shopifyCancelled || undefined,
          duration: shopifyCancelled ? 20_000 : undefined
        });
      } else {
        const description =
          connection.platform === "shopify"
            ? [shopifyCancelled, SHOPIFY_REMOVE_HELP].filter(Boolean).join(" ")
            : response.data.hadAccessKey
              ? "To fully remove Whatching’s access, open WordPress → WooCommerce → Settings → Advanced → REST API, find the Whatching entry, and click Revoke."
              : shopifyCancelled;
        toast.success("Your store is disconnected.", {
          description: description || undefined,
          duration: description ? 20_000 : undefined
        });
      }
      onOpenChange(false);
      await queryClient.invalidateQueries({
        queryKey: storeQueryKey(organizationId)
      });
      if (shopifyCancelled) {
        await queryClient.invalidateQueries({
          queryKey: ["organization", organizationId]
        });
      }
    },
    onError: (error) =>
      toast.error(
        storeErrorMessage(
          error,
          "Your store couldn't be disconnected. Please try again."
        )
      )
  });

  return (
    <AlertDialog open={Boolean(action)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {action === "reconnect"
              ? "Reconnect your store?"
              : `Disconnect ${connection.storeName}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {action === "reconnect"
              ? "We'll remove the current connection so you can connect your store again. Order messages stop until you do. Your order history here is kept for 30 days."
              : hasStorePlugin(connection)
                ? "Order messages and cart reminders will stop. Your order history here is kept for 30 days."
                : connection.platform === "shopify"
                  ? // No past-orders view for Shopify: say why it's kept.
                    `Order messages${connection.settings?.cartReminders?.enabled ? " and cart reminders" : ""} will stop. Your order history is kept for 30 days in case you link the store again.`
                  : "Order messages will stop. Your order history here is kept for 30 days."}
            {shopifyWarning && ` ${shopifyWarning}`}
            {/* A reconnect of the same store keeps the plugin's link. */}
            {hasStorePlugin(connection) &&
              (action === "reconnect"
                ? " The WordPress plugin stays linked if you connect this same store."
                : " If you connect this same store again within 30 days, the WordPress plugin stays linked.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={cn(
              action === "disconnect" &&
                "bg-destructive text-white hover:bg-destructive/90"
            )}
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              mutate();
            }}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {action === "reconnect" ? "Remove and reconnect" : "Disconnect"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const TAB_TRIGGER =
  "h-auto min-h-11 flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-1 py-3 text-muted-foreground shadow-none hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-none";

/**
 * A connected (or connecting) WooCommerce or Shopify store: card, summary
 * and tabs. Shopify has no order statuses to pick, no extra status
 * messages and no cart reminders; it reconnects from the Whatching app
 * inside Shopify admin.
 */
export function ConnectedStore({
  data,
  enabledForPlan
}: {
  data: StoreResponse["data"];
  enabledForPlan: boolean;
}) {
  const connection = data.connection as StoreConnection;
  const queryClient = useQueryClient();
  const organizationId = useOrganizationStore(
    (state) => state.activeOrganization?._id
  );
  const { can } = useCurrentMembership();
  const canManage = can("integrations:manage");
  const { numbers } = useWhatsAppNumberContext();
  const [view, setView] = useStoreView();
  const [endAction, setEndAction] = useState<EndAction | null>(null);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [checkResult, setCheckResult] = useState<
    StoreCheckResponse["data"] | null
  >(null);

  const {
    data: templatesData,
    isError: templatesFailed,
    refetch: refetchTemplates
  } = useQuery({
    queryKey: ["templates", organizationId],
    queryFn: () => getAllTemplates(),
    enabled: Boolean(organizationId)
  });
  const allTemplates = useMemo(
    () => templatesData?.data.templates || [],
    [templatesData]
  );
  const templatesLoaded = Boolean(templatesData);

  const isShopify = connection.platform === "shopify";
  const features = storeFeaturesOf(data.features, connection.platform);
  const statusesQuery = useQuery({
    queryKey: ["store-statuses", connection.id],
    queryFn: () => getStoreStatuses(connection.id),
    enabled:
      connection.status !== "connecting" &&
      (features.shippedStatusChoice || features.customStatuses),
    staleTime: 5 * 60_000,
    retry: 1
  });
  const statuses = useMemo(
    () => statusesQuery.data?.data.statuses || [],
    [statusesQuery.data]
  );
  const statusesError = statusesQuery.isError
    ? storeErrorMessage(
        statusesQuery.error,
        "We couldn't read your store's order statuses just now."
      )
    : null;
  const statusName = (slug: string) =>
    statuses.find((status) => status.slug === slug)?.name ||
    humanizeStatus(slug);

  // The previews show totals in the store's currency, as its orders do.
  const currency =
    useStoreOrdersPage(connection.id, 1, "all", { live: false }).data?.data
      .orders[0]?.currency || undefined;

  // Templates belong to the WhatsApp account of the number that sends.
  const senderId = connection.settings?.senderPhoneNumberId;
  const sender =
    numbers.find((number) => number.phoneNumberId === senderId) ||
    numbers.find((number) => number.isDefault) ||
    numbers[0];
  const templateOptions = useMemo(
    () => storeTemplateOptions(allTemplates, sender?.wabaId),
    [allTemplates, sender?.wabaId]
  );
  // Cart reminders: WooCommerce through the plugin, Shopify without one.
  const cartMode = cartRemindersMode(features, connection);
  const showCarts = cartMode !== null;
  const cartTemplateOptions = useMemo(
    () => templateOptions.filter(isCartReminderTemplate),
    [templateOptions]
  );

  const { mutate: check, isPending: isChecking } = useMutation({
    mutationFn: () => checkStoreConnection(connection.id),
    meta: { showToast: false },
    onSuccess: (response) => {
      setCheckResult(response.data);
      // A failed check also updates the store's status on the server.
      queryClient.invalidateQueries({
        queryKey: storeQueryKey(organizationId)
      });
    },
    onError: (error) =>
      setCheckResult({
        reachable: false,
        message: storeErrorMessage(
          error,
          "We couldn't check your store just now. Please try again."
        )
      })
  });

  const status = storeStatusPresentation(connection.status);
  const checkedAt = lastCheckedAt(connection);
  const checked = checkedAt
    ? formatRelative(checkedAt).replace(/^Just now$/, "just now")
    : null;
  const tabs = STORE_TABS.filter((tab) => tab.id !== "carts" || showCarts);
  const tab: StoreTab =
    view.tab === "carts" && !showCarts ? "overview" : view.tab;
  const openTab = (next: StoreTab) => setView({ tab: next });
  const needsAttention = connection.status === "needs_attention";
  const attentionText =
    connection.attention?.message ||
    "Whatching can't reach your store right now.";
  const fixButton =
    canManage &&
    (isShopify ? (
      <Button asChild variant="outline" className="shrink-0 bg-white">
        <a href={shopifyAppUrl(connection)} target="_blank" rel="noreferrer">
          Open in Shopify
          <ExternalLink className="size-4" />
        </a>
      </Button>
    ) : (
      <Button
        variant="outline"
        className="shrink-0 bg-white"
        onClick={() => setEndAction("reconnect")}
      >
        Reconnect
      </Button>
    ));

  return (
    <div className="space-y-4">
      {/* One banner: the add-on first; an unreachable store joins it as a
          second line instead of stacking another warning. */}
      {!enabledForPlan && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div>
              <p>Store messages are paused: the Store add-on is off.</p>
              {needsAttention && (
                <p className="mt-1 text-amber-800">
                  Also: {attentionText}
                  {canManage && " "}
                  {canManage &&
                    (isShopify ? (
                      <a
                        href={shopifyAppUrl(connection)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary hover:underline"
                      >
                        Open in Shopify
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="cursor-pointer font-medium text-primary hover:underline"
                        onClick={() => setEndAction("reconnect")}
                      >
                        Reconnect
                      </button>
                    ))}
                </p>
              )}
            </div>
          </div>
          <StoreAddonButton className="shrink-0" showSummary={false} />
        </div>
      )}

      {/* Store card */}
      <section className="overflow-hidden rounded-lg border bg-white shadow-xs">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ShoppingBag className="size-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-heading text-lg font-semibold">
                  {connection.storeName}
                </h2>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    badgeToneClass[status.tone]
                  )}
                >
                  {status.label}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                <a
                  href={connection.storeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  {displayStoreUrl(connection.storeUrl)}
                </a>
                {` · ${storePlatformLabel(connection.platform)}`}
                {checked && ` · checked ${checked}`}
              </p>
            </div>
          </div>
          {canManage && (
            <div className="flex shrink-0 gap-2">
              {/* Nothing to check until setup finishes. */}
              {connection.status !== "connecting" && (
                <Button
                  variant="outline"
                  className="min-h-11 sm:min-h-9"
                  onClick={() => check()}
                  disabled={isChecking}
                >
                  {isChecking ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  Check connection
                </Button>
              )}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 sm:size-9"
                    aria-label="More store options"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {/* A Shopify store reconnects from inside Shopify. */}
                  {!isShopify && (
                    <DropdownMenuItem
                      onSelect={() => setEndAction("reconnect")}
                    >
                      Reconnect
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() => setEndAction("disconnect")}
                  >
                    Disconnect store
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        {connection.status === "connecting" && (
          <p className="border-t bg-muted/40 px-4 py-3 text-sm text-muted-foreground sm:px-5">
            We&apos;re finishing setting up your store. This usually takes a
            minute.
          </p>
        )}

        {/* Needing attention, the banner's Open in Shopify says it. */}
        {isShopify && !(needsAttention && enabledForPlan) && (
          <p className="flex flex-wrap items-center gap-x-2 border-t px-4 py-3 text-sm text-muted-foreground sm:px-5">
            This store&apos;s plan and setup are in the Whatching app inside
            your Shopify admin.
            <a
              href={shopifyAppUrl(connection)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Open in Shopify
              <ExternalLink className="size-3.5" />
            </a>
          </p>
        )}

        {needsAttention && enabledForPlan && (
          <div className="flex flex-col gap-3 border-t border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              {attentionText}
            </p>
            {fixButton}
          </div>
        )}

        {templatesFailed && !templatesData && (
          <p
            className="flex flex-wrap items-center gap-x-2 border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:px-5"
            role="alert"
          >
            Your WhatsApp templates couldn&apos;t be loaded, so messages may
            look like they have none.
            <button
              type="button"
              className="cursor-pointer font-medium text-primary hover:underline"
              onClick={() => refetchTemplates()}
            >
              Try again
            </button>
          </p>
        )}

        {checkResult && (
          <StoreCheckNote
            result={checkResult}
            className="border-t px-4 py-3 sm:px-5"
          />
        )}

        <StoreSummaryRow
          connectionId={connection.id}
          pluginLinked={cartRemindersReady(connection)}
          showCarts={features.cartReminders}
          onOpenActivity={setView}
        />
      </section>

      <Tabs
        value={tab}
        onValueChange={(next) => openTab(next as StoreTab)}
        className="gap-0 rounded-lg border bg-white shadow-xs"
      >
        <TabsList
          aria-label="Store sections"
          className="h-auto w-full justify-start gap-6 overflow-x-auto rounded-none border-b bg-transparent p-0 px-4 sm:px-5"
        >
          {tabs.map((entry) => (
            <TabsTrigger
              key={entry.id}
              value={entry.id}
              className={TAB_TRIGGER}
            >
              {entry.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="p-4 sm:p-5">
          <StoreOverviewTab
            connection={connection}
            statusName={statusName}
            templates={allTemplates}
            templatesLoaded={templatesLoaded}
            numbers={numbers}
            canManage={canManage}
            showCarts={showCarts}
            paused={!enabledForPlan || needsAttention}
            onOpenTab={openTab}
            onCreateTemplates={() => setIsTemplatesOpen(true)}
          />
        </TabsContent>

        <TabsContent value="messages" className="p-4 sm:p-5">
          <StoreOrderMessagesTab
            connection={connection}
            templateVariables={data.templateVariables}
            templates={{ options: templateOptions, allTemplates }}
            templatesLoaded={templatesLoaded}
            statuses={statuses}
            statusesError={statusesError}
            onRetryStatuses={() => statusesQuery.refetch()}
            currency={currency}
            canManage={canManage}
            features={features}
            onOpenTemplates={() => setIsTemplatesOpen(true)}
          />
        </TabsContent>

        {showCarts && (
          // Kept mounted, so unsaved reminder changes survive other tabs.
          <TabsContent
            value="carts"
            forceMount
            className="p-4 data-[state=inactive]:hidden sm:p-5"
          >
            <StoreCartRemindersTab
              connection={connection}
              readyMadeCartTemplate={data.readyMadeCartTemplate}
              variables={data.templateVariables.cart_reminder}
              templates={{ options: cartTemplateOptions, allTemplates }}
              templatesLoaded={templatesLoaded}
              currency={currency}
              canManage={canManage}
              usesPlugin={cartMode === "plugin"}
            />
          </TabsContent>
        )}

        <TabsContent value="activity" className="p-4 sm:p-5">
          <StoreActivityTab
            connection={connection}
            statuses={statuses}
            view={view}
            onChange={setView}
            showCarts={showCarts}
          />
        </TabsContent>
      </Tabs>

      <EndConnectionDialog
        connection={connection}
        action={endAction}
        onOpenChange={(open) => !open && setEndAction(null)}
      />
      <StoreReadyMadeDialog
        open={isTemplatesOpen}
        onOpenChange={setIsTemplatesOpen}
        connection={connection}
        readyMadeTemplates={data.readyMadeTemplates}
        templateVariables={data.templateVariables}
        templates={allTemplates}
        currency={currency}
      />
    </div>
  );
}
