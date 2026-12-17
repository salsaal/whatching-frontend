"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import Script from "next/script";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { getBotSettings } from "@/client-api/functions/bot";
import {
  listCampaigns,
  updateCampaignSource
} from "@/client-api/functions/campaigns";
import type {
  AdsRange,
  CampaignSource
} from "@/client-api/types/campaigns.type";
import { AdAccountRow } from "@/components/campaigns/AdAccountRow";
import { useAdReplyFlows } from "@/components/campaigns/AdReplyChoice";
import { AdReplyCard } from "@/components/campaigns/AdReplyCard";
import { AdReplyDialog } from "@/components/campaigns/AdReplyDialog";
import { AdResultsDialog } from "@/components/campaigns/AdResultsDialog";
import { AdsFilter, AdsList, AdsSort } from "@/components/campaigns/AdsList";
import { AdsChecklist } from "@/components/campaigns/AdsChecklist";
import { RenameAdDialog } from "@/components/campaigns/RenameAdDialog";
import { PermissionGate } from "@/components/common/NoAccess";
import { LeadFormsTab } from "@/components/leadForms/LeadFormsTab";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";
import AppLayout from "@/layouts/AppLayout";
import { useLeadFormsAvailable } from "@/hooks/useLeadFormsAccess";
import { LEAD_FORMS_TAB } from "@/lib/leadForms";
import { cn } from "@/lib/utils";
import { useOrganizationStore } from "@/stores/organizationStore";

const facebookGraphVersion =
  process.env.NEXT_PUBLIC_META_GRAPH_VERSION || "v20.0";
const metaAppId = process.env.NEXT_PUBLIC_META_APP_ID;

const PAGE_SIZE = 50;

function AdsPageContent() {
  const queryClient = useQueryClient();
  const { can, isOwnerOrAdmin } = useCurrentMembership();
  const activeOrganization = useOrganizationStore(
    (state) => state.activeOrganization
  );
  const orgId = activeOrganization?._id;
  const metaConfig = activeOrganization?.metaConfig;
  // Ad replies are bot work (flows:manage) and need a WhatsApp account.
  const canManageReplies = can("flows:manage");
  const canRenameAds = can("contacts:manage");
  const showAdReply =
    canManageReplies &&
    Boolean(metaConfig?.wabaId || metaConfig?.phoneNumberId);

  // Ads, or Lead forms (/campaigns?tab=lead-forms, also from the owner's
  // "Leads stopped coming in" email). Hidden unless the server says they're
  // available to this workspace.
  const { available: showLeadForms, isChecking: isCheckingLeadForms } =
    useLeadFormsAvailable();
  const [tabParam, setTab] = useQueryState("tab", parseAsString);
  const tab =
    tabParam === LEAD_FORMS_TAB && (showLeadForms || isCheckingLeadForms)
      ? "lead-forms"
      : "ads";
  const [range, setRange] = useState<AdsRange>("30d");
  const [sort, setSort] = useState<AdsSort>("recent");
  const [filter, setFilter] = useState<AdsFilter>("all");
  const [page, setPage] = useState(1);
  const [replyAd, setReplyAd] = useState<CampaignSource | null>(null);
  const [renameAd, setRenameAd] = useState<CampaignSource | null>(null);
  const [resultsAd, setResultsAd] = useState<CampaignSource | null>(null);

  // AdAccountConnection's Meta login only needs window.FB to exist by the
  // time it's clicked.
  useEffect(() => {
    if (!metaAppId) return;
    window.fbAsyncInit = () => {
      window.FB?.init({
        appId: metaAppId,
        autoLogAppEvents: true,
        xfbml: true,
        version: facebookGraphVersion
      });
    };
    if (window.FB) window.fbAsyncInit();
  }, []);

  const adsQuery = useQuery({
    queryKey: ["campaigns", orgId, { range, sort, filter, page }],
    queryFn: () =>
      listCampaigns({
        sort,
        range,
        page,
        limit: PAGE_SIZE,
        waiting: filter === "waiting",
        needsReview: filter === "guessed"
      }),
    enabled: Boolean(orgId),
    refetchOnMount: true,
    refetchOnWindowFocus: true
  });
  // How many names we guessed, for the line that offers to fix them.
  const { data: guessedData } = useQuery({
    queryKey: ["campaigns", orgId, "guessed-count"],
    queryFn: () => listCampaigns({ needsReview: true, limit: 1 }),
    enabled: Boolean(orgId)
  });
  // The all-ads reply, for "Same as all ads (now: …)". Same cache as the
  // reply card; only for people who can see the bot's settings.
  const { data: botData } = useQuery({
    queryKey: ["bot-settings", orgId],
    queryFn: getBotSettings,
    enabled: Boolean(orgId) && canManageReplies
  });
  const botSettings = botData?.data?.settings;
  const ads = adsQuery.data?.data;
  const { flows } = useAdReplyFlows(
    canManageReplies && Boolean(ads?.campaigns.length)
  );

  const adAccountConnected =
    Boolean(metaConfig?.adAccountId) || Boolean(ads?.adAccount?.connected);

  const { mutate: restoreMetaName } = useMutation({
    mutationFn: (ad: CampaignSource) =>
      updateCampaignSource({ campaignSourceId: ad._id, resetName: true }),
    meta: { showToast: false },
    onSuccess: () => {
      toast.success("Meta's name is back.");
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
    },
    onError: (error: AxiosError<{ message?: string }>) =>
      toast.error(
        error.response?.data?.message ||
          "Couldn't put back Meta's name. Try again."
      )
  });

  const hasAds =
    filter !== "all" ||
    (ads?.pagination.total ?? 0) > 0 ||
    (ads?.waitingCount ?? 0) > 0;

  return (
    <AppLayout>
      {metaAppId && (
        <Script
          id="facebook-jssdk"
          src="https://connect.facebook.net/en_US/sdk.js"
          strategy="afterInteractive"
        />
      )}
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <section>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">
            Meta Ads
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            People who message you from your Facebook and Instagram ads
          </p>
        </section>

        {showLeadForms && (
          <div
            role="tablist"
            aria-label="Meta Ads"
            className="flex gap-1 border-b text-sm font-medium"
          >
            {(
              [
                ["ads", "Ads"],
                ["lead-forms", "Lead forms"]
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key === "ads" ? null : LEAD_FORMS_TAB)}
                className={cn(
                  "-mb-px cursor-pointer border-b-2 px-3 py-2",
                  tab === key
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {tab === "lead-forms" ? (
          <LeadFormsTab />
        ) : (
          <>
            <AdAccountRow
              connected={adAccountConnected}
              accountName={metaConfig?.adAccountName}
              lastCheckedAt={ads?.adAccount?.lastCheckedAt}
              canManage={isOwnerOrAdmin}
            />

            {ads && (
              <AdsChecklist
                orgId={orgId || ""}
                replyChosen={!showAdReply || Boolean(botSettings?.adReply)}
                adAccountConnected={adAccountConnected}
                hasAds={hasAds}
              />
            )}

            {showAdReply && (
              <AdReplyCard adAccountConnected={adAccountConnected} />
            )}

            <AdsList
              data={ads}
              isLoading={adsQuery.isLoading}
              isError={adsQuery.isError && !ads}
              range={range}
              onRangeChange={(next) => {
                setRange(next);
                setPage(1);
              }}
              sort={sort}
              onSortChange={(next) => {
                setSort(next);
                setPage(1);
              }}
              filter={filter}
              onFilterChange={(next) => {
                setFilter(next);
                setPage(1);
              }}
              page={page}
              onPageChange={setPage}
              guessedCount={guessedData?.data.pagination.total ?? 0}
              adAccountConnected={adAccountConnected}
              canManageReplies={canManageReplies}
              flows={flows}
              allAds={botSettings?.adReply}
              onReply={setReplyAd}
              // The server allows results to owners and admins, and
              // renaming to people who can manage contacts.
              onRename={canRenameAds ? setRenameAd : undefined}
              onResults={isOwnerOrAdmin ? setResultsAd : undefined}
              onUseMetaName={
                canRenameAds ? (ad) => restoreMetaName(ad) : undefined
              }
              showFormLeads={showLeadForms}
            />
          </>
        )}
      </div>

      <RenameAdDialog
        key={renameAd?._id || "none"}
        campaign={renameAd}
        onOpenChange={(open) => !open && setRenameAd(null)}
      />
      <AdResultsDialog
        campaign={resultsAd}
        initialRange={range}
        onOpenChange={(open) => !open && setResultsAd(null)}
      />
      {canManageReplies && (
        <AdReplyDialog
          campaign={replyAd}
          onOpenChange={(open) => !open && setReplyAd(null)}
        />
      )}
    </AppLayout>
  );
}

export default function AdsPage() {
  return (
    <PermissionGate permission="contacts:view" feature="Meta Ads">
      <AdsPageContent />
    </PermissionGate>
  );
}
