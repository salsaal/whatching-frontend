import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  ExternalLink,
  Info,
  Loader2,
  PackageCheck,
  ShoppingCart
} from "lucide-react";
import { type FormEvent, useState } from "react";

import { connectWooCommerce } from "@/client-api/functions/stores";
import type {
  StoreConnection,
  StorePlatform
} from "@/client-api/types/stores.type";
import type { TemplateComponent } from "@/client-api/types/templates.type";
import { StoreAddonButton } from "@/components/store/StoreAddonButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WhatsAppPreview } from "@/components/whatsapp/WhatsAppPreview";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import { formatDate } from "@/lib/billing";
import { isShopifyLinked } from "@/lib/shopifyBilling";
import { storeErrorMessage } from "@/lib/store";
import {
  needsPlanForStoreAddon,
  paysStoreAddonOnWebsite,
  shopifyAppStoreUrl,
  storeAddonPriceLabel
} from "@/lib/storeAddon";
import { disconnectedByOwner, formatDayMonth } from "@/lib/storePage";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const WHAT_IT_DOES = [
  {
    icon: PackageCheck,
    title: "Order updates",
    text: "Confirmed, shipped and cancelled, sent as they happen."
  },
  {
    icon: Banknote,
    title: "Cash on delivery",
    text: "Customers confirm or cancel a COD order on WhatsApp before you ship."
  },
  {
    icon: ShoppingCart,
    title: "Cart reminders",
    text: "Up to three reminders when a shopper leaves (WooCommerce)."
  }
];

// A sample order message for the preview (English sample names).
const SAMPLE_ORDER_MESSAGE: TemplateComponent[] = [
  {
    type: "BODY",
    text: "Hi Emma, your order #1042 from Linen House is confirmed. Total: \u20b91,499. We'll message you here when it ships."
  } as TemplateComponent,
  { type: "FOOTER", text: "Linen House" } as TemplateComponent
];

/** Free in the trial, or given by Whatching: a line above the store screens. */
export function StoreFreeAccessLine() {
  const { isOwner } = useCurrentMembership();
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const access = organization?.storeAccess;
  if (!access || isShopifyLinked(organization)) return null;
  const addon = access.addon;
  // Already bought to carry on after: nothing to offer.
  if (["pending", "authenticated", "active"].includes(addon.status)) {
    return null;
  }
  const until =
    access.reason === "trial"
      ? organization?.trialEndsAt
      : access.reason === "grant"
        ? addon.grantedUntil
        : null;
  if (!until) return null;
  const price = storeAddonPriceLabel(access).replace("/month", " a month");
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-white p-4 text-sm shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <p>
        {access.reason === "trial"
          ? "Included in your free trial."
          : `Free from Whatching until ${formatDate(until)}.`}{" "}
        <span className="text-muted-foreground">
          {isOwner
            ? `After ${formatDate(until)}: ${price} if you keep it.`
            : `After ${formatDate(until)}, your workspace owner can keep it for ${price}.`}
        </span>
      </p>
      {isOwner && (
        <StoreAddonButton
          className="shrink-0"
          showSummary={false}
          label={
            access.reason === "trial"
              ? "Keep it after the trial"
              : `Keep it after ${formatDate(until).replace(/ \d{4}$/, "")}`
          }
        />
      )}
    </div>
  );
}

/**
 * Screen A: the store is off. What the Store add-on does, which stores it
 * works with, what it costs next to the plan, and the one next step: choose
 * a plan, add the add-on here, or ask the owner.
 */
export function StorePlanNotice() {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const linked = isShopifyLinked(organization);
  const needsPlan = needsPlanForStoreAddon(organization);
  const price = storeAddonPriceLabel(organization?.storeAccess);
  const [platform, setPlatform] = useState<StorePlatform>(
    organization?.shopifyBilling?.shopDomain ? "shopify" : "woocommerce"
  );
  // Linked to Shopify already: its own button says where to go.
  const isShopify = platform === "shopify" && !linked;

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-5 rounded-lg border bg-white p-5 shadow-xs sm:p-6">
        <ul className="space-y-3">
          {WHAT_IT_DOES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Icon className="size-4" />
              </div>
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        {!linked && (
          <StorePlatformChoice
            value={platform}
            onChange={setPlatform}
            hints={{
              woocommerce: "Connect it here once the Store add-on is on.",
              shopify: "Install Whatching from the Shopify App Store."
            }}
          />
        )}

        {isShopify && <ShopifyInstall billedByShopify />}

        {!linked && !isShopify && (
          <div className="rounded-md bg-muted/50 p-3 text-sm">
            <p className="font-medium">Store add-on: {price}</p>
            <p className="text-muted-foreground">
              {needsPlan
                ? "Added to a Basic or Pro plan; it renews with your plan each month."
                : "Cancel any time; it works until the date you've paid for."}
            </p>
          </div>
        )}

        {needsPlan && !linked && !isShopify && (
          <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">1</span> Choose a
              plan
            </li>
            <li>
              <span className="font-medium text-foreground">2</span> Add the
              Store add-on
            </li>
            <li>
              <span className="font-medium text-foreground">3</span> Connect
              your store
            </li>
          </ol>
        )}

        {!isShopify && <StoreAddonButton />}
      </div>

      <aside className="self-start rounded-lg border bg-[#efeae2] p-4 shadow-xs">
        <p className="mb-2 text-xs font-medium text-slate-600">
          What your customer sees
        </p>
        <WhatsAppPreview components={SAMPLE_ORDER_MESSAGE} compact />
      </aside>
    </section>
  );
}

/** "Which store do you have?": WooCommerce or Shopify, as two cards. */
function StorePlatformChoice({
  value,
  onChange,
  hints
}: {
  value: StorePlatform;
  onChange: (platform: StorePlatform) => void;
  hints?: Record<StorePlatform, string>;
}) {
  const options: { value: StorePlatform; label: string }[] = [
    { value: "woocommerce", label: "WooCommerce" },
    { value: "shopify", label: "Shopify" }
  ];
  return (
    <div>
      <p className="text-sm font-medium">Which store do you have?</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "cursor-pointer rounded-md border p-3 text-left text-sm transition",
              value === option.value
                ? "border-primary bg-primary/5 ring-1 ring-primary"
                : "hover:border-foreground/30"
            )}
          >
            <span className="block font-medium">{option.label}</span>
            {hints && (
              <span className="mt-0.5 block text-muted-foreground">
                {hints[option.value]}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A Shopify store: install Whatching from the Shopify App Store (new tab).
 * Shopify then opens Whatching inside the store's admin, where it's linked
 * to this workspace.
 */
function ShopifyInstall({
  billedByShopify = false
}: {
  /** Before the Store add-on: say Shopify bills it. */
  billedByShopify?: boolean;
}) {
  const organization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const workspaceName = organization?.name || "";
  // A Store add-on paid on the website moves to Shopify billing.
  const paidHere = paysStoreAddonOnWebsite(organization?.storeAccess);
  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-4 text-sm">
      <p>
        Install Whatching from the Shopify App Store. It takes a minute, and
        your orders start getting WhatsApp messages.
      </p>
      <Button asChild>
        <a href={shopifyAppStoreUrl()} target="_blank" rel="noreferrer">
          Install from the Shopify App Store
          <ExternalLink className="size-4" />
        </a>
      </Button>
      <p className="text-muted-foreground">
        After you install, Whatching opens inside your Shopify admin. Choose
        &ldquo;I already use Whatching&rdquo;, sign in, and pick{" "}
        {workspaceName ? `“${workspaceName}”` : "this workspace"} to link your
        store.
        {billedByShopify &&
          " Shopify adds the Store add-on to your Shopify bill."}
      </p>
      {paidHere && (
        <p className="text-muted-foreground">
          Once your Shopify store is linked, Shopify bills the Store add-on and
          your current one here stops renewing. The days you&apos;ve paid are
          kept.
        </p>
      )}
    </div>
  );
}

/**
 * Screen B: connect a store. WooCommerce connects here; Shopify installs
 * from the Shopify App Store (picked when the last store was Shopify).
 */
export function StoreConnectForm({
  previous
}: {
  previous: StoreConnection | null;
}) {
  const [platform, setPlatform] = useState<StorePlatform>(
    previous?.platform === "shopify" ? "shopify" : "woocommerce"
  );
  return (
    <div className="space-y-4">
      <StorePlatformChoice value={platform} onChange={setPlatform} />
      {platform === "shopify" ? (
        <section className="rounded-lg border bg-white shadow-xs">
          <div className="border-b p-5 sm:p-6">
            <h2 className="font-heading text-xl font-semibold">
              Connect your Shopify store
            </h2>
          </div>
          <div className="p-5 sm:p-6">
            <ShopifyInstall />
          </div>
        </section>
      ) : (
        <WooCommerceConnectForm previous={previous} />
      )}
    </div>
  );
}

/**
 * Connect a WooCommerce store. Shown with no store, an earlier attempt that
 * wasn't finished (pending) or one that was removed or failed to set up
 * (disconnected; its message explains why).
 */
function WooCommerceConnectForm({
  previous
}: {
  previous: StoreConnection | null;
}) {
  const { can } = useCurrentMembership();
  const canManage = can("integrations:manage");
  const workspaceName = useOrganizationStore(
    (state) => state.activeOrganization?.name || ""
  );
  const [storeUrl, setStoreUrl] = useState(
    previous?.status === "pending" ? previous.storeUrl || "" : ""
  );
  const [storeName, setStoreName] = useState(
    (previous?.status === "pending" && previous.storeName) || workspaceName
  );
  const [optInConfirmed, setOptInConfirmed] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [error, setError] = useState("");

  const { mutate: connect, isPending } = useMutation({
    mutationFn: connectWooCommerce,
    meta: { showToast: false },
    onSuccess: (response) => {
      // Same tab: WooCommerce sends the merchant back to
      // /store/woocommerce/return when they approve or deny.
      window.location.assign(response.data.authorizeUrl);
    },
    onError: (connectError) =>
      setError(
        storeErrorMessage(
          connectError,
          "We couldn't start connecting your store. Please try again."
        )
      )
  });

  const nameForSentence = storeName.trim() || "your store";
  const canSubmit =
    canManage && storeUrl.trim().length >= 3 && optInConfirmed && !isPending;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError("");
    connect({
      storeUrl: storeUrl.trim(),
      storeName: storeName.trim() || undefined,
      optInConfirmed
    });
  };

  return (
    <section className="rounded-lg border bg-white shadow-xs">
      <div className="border-b p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold">
          Connect your WooCommerce store
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Send order confirmations, cash-on-delivery checks and completed-order
          updates to your customers on WhatsApp.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6">
        {previous?.status === "disconnected" && previous.setupFailure && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p>{previous.setupFailure.message}</p>
          </div>
        )}
        {/* Disconnected for another reason (the server's own sentence). */}
        {previous?.status === "disconnected" &&
          !previous.setupFailure &&
          !disconnectedByOwner(previous) &&
          previous.disconnectReason && (
            <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>{previous.disconnectReason} Connect it again below.</p>
            </div>
          )}
        {disconnectedByOwner(previous) && previous?.disconnectedAt && (
          <p className="rounded-md bg-muted/60 p-3 text-sm text-muted-foreground">
            You disconnected {previous.storeName} on{" "}
            {formatDayMonth(new Date(previous.disconnectedAt))}. Connect it
            again below.
          </p>
        )}
        {previous?.status === "pending" && (
          <p className="rounded-md bg-muted/60 p-3 text-sm text-muted-foreground">
            Your last attempt to connect wasn&apos;t finished. Connect again to
            start over.
          </p>
        )}

        <div className="rounded-md bg-muted/50 p-3 text-sm">
          <p className="font-medium">Before you start</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>Your site&apos;s address starts with https://.</li>
            <li>
              In WordPress, Settings › Permalinks isn&apos;t set to
              &ldquo;Plain&rdquo;. WooCommerce can&apos;t connect with plain
              links.
            </li>
            <li>You can sign in to your WordPress admin.</li>
          </ul>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="store-url">Store address</Label>
            <Input
              id="store-url"
              className="mt-2"
              value={storeUrl}
              onChange={(event) => setStoreUrl(event.target.value)}
              placeholder="https://yourstore.com"
              inputMode="url"
              autoComplete="url"
              disabled={!canManage || isPending}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Your store needs a secure address (https).
            </p>
          </div>
          <div>
            <Label htmlFor="store-name">Store name customers see</Label>
            <Input
              id="store-name"
              className="mt-2"
              value={storeName}
              maxLength={80}
              onChange={(event) => setStoreName(event.target.value)}
              disabled={!canManage || isPending}
            />
          </div>
        </div>

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={optInConfirmed}
              onCheckedChange={(checked) => setOptInConfirmed(checked === true)}
              disabled={!canManage || isPending}
            />
            <span>
              My store&apos;s checkout tells customers they&apos;ll receive
              order updates from {nameForSentence} on WhatsApp.
            </span>
          </label>
          <button
            type="button"
            onClick={() => setShowExample((value) => !value)}
            className="mt-1 ml-7 cursor-pointer text-xs font-medium text-primary hover:underline"
            aria-expanded={showExample}
          >
            What should it say?
          </button>
          {showExample && (
            <p className="mt-2 ml-7 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
              Add a short line near the checkout button, for example:{" "}
              <span className="font-medium text-foreground">
                &ldquo;We&apos;ll send your order updates on WhatsApp.&rdquo;
              </span>
            </p>
          )}
        </div>

        <div className="flex gap-2 rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
          <p>
            WooCommerce will ask you to approve Whatching. We use it to read
            your orders, add order notes and get order updates.
          </p>
        </div>

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!canSubmit}>
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Connect WooCommerce
          </Button>
          {!canManage && (
            <p className="text-sm text-muted-foreground">
              Ask your workspace owner or an admin to connect your store.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
