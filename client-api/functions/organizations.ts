import api from "../axiosInstance";
import { ORGANIZATION_ENDPOINTS } from "../endpoints";
import { ApiResponse } from "../types/api";
import {
  AdAccountsResponse,
  AdAccountSignupCompletePayload,
  AdAccountSignupCompleteResponse,
  ConnectMetaPayload,
  CoexistenceContactSyncResponse,
  DeleteOrganizationResponse,
  EmbeddedSignupConnectPayload,
  IntegrationStatusResponse,
  TeamInvitePayload,
  TeamInviteResponse,
  TeamInvitesResponse,
  TrialAvailabilityResponse,
  AiTokenPackagesResponse,
  AiTokenTopupResponse,
  AiTokenUsageResponse,
  VerifyAiTokenTopupPayload,
  VerifyAiTokenTopupResponse,
  BillingHistoryResponse,
  BillingPeriod,
  BillingProfile,
  BillingProfileResponse,
  CancelStoreAddonResponse,
  CancelSubscriptionResponse,
  ContactPackOfferResponse,
  RemoveContactPacksResponse,
  StartContactPacksResponse,
  SyncContactPacksResponse,
  ChangePlanResponse,
  InvoicesResponse,
  OrganizationResponse,
  OrganizationsResponse,
  PermissionAccessState,
  RequestCoexistenceContactSyncPayload,
  CreateSupportRequestPayload,
  ResumeSubscriptionResponse,
  RetryInvoiceResponse,
  SelectAdAccountResponse,
  StartStoreAddonResponse,
  StoreAddonOfferResponse,
  BillingPlansResponse,
  BillingSummaryResponse,
  StartTrialResponse,
  SupportRequestResponse,
  SupportRequestsResponse,
  SyncStoreAddonResponse,
  SyncSubscriptionResponse,
  SubscribeResponse,
  TeamResponse,
  CurrentMembership,
  MyMembershipResponse,
  WhatsAppPhoneNumberResponse,
  WhatsAppPhoneNumbersResponse,
  WhatsAppOutboundReadinessResponse,
  PlanChangePreviewResponse
} from "../types/organizations.type";

export const getMyOrganizations = async (): Promise<OrganizationsResponse> => {
  const res = await api.get<OrganizationsResponse>(
    ORGANIZATION_ENDPOINTS.MY_ORGANIZATIONS
  );
  return res.data;
};

// Owners and admins. Send at least one; `name` is 2-80 characters.
export const updateOrganizationSettings = async (payload: {
  name?: string;
  timezone?: string;
}): Promise<OrganizationResponse> => {
  const res = await api.patch<OrganizationResponse>(
    ORGANIZATION_ENDPOINTS.UPDATE_SETTINGS,
    payload
  );
  return res.data;
};

export const getOrganization = async (): Promise<OrganizationResponse> => {
  const res = await api.get<OrganizationResponse>(
    ORGANIZATION_ENDPOINTS.GET_ORGANIZATION
  );
  return res.data;
};

export const setupOrganization = async (payload: {
  name: string;
}): Promise<OrganizationResponse> => {
  const res = await api.post<OrganizationResponse>(
    ORGANIZATION_ENDPOINTS.SETUP,
    payload
  );
  return res.data;
};

export const deleteOrganization = async (payload: {
  confirmation: string;
}): Promise<DeleteOrganizationResponse> => {
  const res = await api.delete<DeleteOrganizationResponse>(
    ORGANIZATION_ENDPOINTS.DELETE_ORGANIZATION,
    { data: payload }
  );
  return res.data;
};

export const getIntegrationStatus =
  async (): Promise<IntegrationStatusResponse> => {
    const res = await api.get<IntegrationStatusResponse>(
      ORGANIZATION_ENDPOINTS.INTEGRATION_STATUS
    );
    return res.data;
  };

export const manualConnectWhatsAppNumber = async (
  payload: ConnectMetaPayload
): Promise<OrganizationResponse> => {
  const res = await api.post<OrganizationResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBERS_MANUAL_CONNECT,
    payload
  );
  return res.data;
};

export const connectMetaEmbeddedSignup = async (
  payload: EmbeddedSignupConnectPayload
): Promise<OrganizationResponse> => {
  const res = await api.post<OrganizationResponse>(
    ORGANIZATION_ENDPOINTS.CONNECT_META_EMBEDDED_SIGNUP,
    payload
  );
  return res.data;
};

export const syncMetaIntegration =
  async (): Promise<IntegrationStatusResponse> => {
    const res = await api.post<IntegrationStatusResponse>(
      ORGANIZATION_ENDPOINTS.SYNC_INTEGRATION
    );
    return res.data;
  };

export const listAdAccounts = async (): Promise<AdAccountsResponse> => {
  const res = await api.get<AdAccountsResponse>(
    ORGANIZATION_ENDPOINTS.AD_ACCOUNTS
  );
  return res.data;
};

export const selectAdAccount = async (payload: {
  adAccountId: string;
  adAccountName?: string;
}): Promise<SelectAdAccountResponse> => {
  const res = await api.post<SelectAdAccountResponse>(
    ORGANIZATION_ENDPOINTS.SELECT_AD_ACCOUNT,
    payload
  );
  return res.data;
};

export const completeAdAccountSignup = async (
  payload: AdAccountSignupCompletePayload
): Promise<AdAccountSignupCompleteResponse> => {
  const res = await api.post<AdAccountSignupCompleteResponse>(
    ORGANIZATION_ENDPOINTS.AD_ACCOUNT_COMPLETE_SIGNUP,
    payload
  );
  return res.data;
};

export const disconnectAdAccount = async (): Promise<ApiResponse> => {
  const res = await api.post<ApiResponse>(
    ORGANIZATION_ENDPOINTS.AD_ACCOUNT_DISCONNECT
  );
  return res.data;
};

export const requestCoexistenceContactSync = async (
  payload: RequestCoexistenceContactSyncPayload = {}
): Promise<CoexistenceContactSyncResponse> => {
  const res = await api.post<CoexistenceContactSyncResponse>(
    ORGANIZATION_ENDPOINTS.COEXISTENCE_CONTACT_SYNC,
    payload
  );
  return res.data;
};

export const getWhatsAppPhoneNumbers =
  async (): Promise<WhatsAppPhoneNumbersResponse> => {
    const res = await api.get<WhatsAppPhoneNumbersResponse>(
      ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBERS
    );
    return res.data;
  };

export const getWhatsAppOutboundReadiness = async (
  phoneNumberRecordId: string
): Promise<WhatsAppOutboundReadinessResponse> => {
  const res = await api.get<WhatsAppOutboundReadinessResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_OUTBOUND_READINESS(phoneNumberRecordId)
  );
  return res.data;
};

export const testWhatsAppOutboundReadiness = async (
  phoneNumberRecordId: string
): Promise<WhatsAppOutboundReadinessResponse> => {
  const res = await api.post<WhatsAppOutboundReadinessResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_OUTBOUND_READINESS_TEST(phoneNumberRecordId)
  );
  return res.data;
};

export const syncWhatsAppPhoneNumbers =
  async (): Promise<WhatsAppPhoneNumbersResponse> => {
    const res = await api.post<WhatsAppPhoneNumbersResponse>(
      ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBERS_SYNC
    );
    return res.data;
  };

export const updateWhatsAppPhoneNumber = async ({
  phoneNumberRecordId,
  activeCanvasId,
  metadata
}: {
  phoneNumberRecordId: string;
  activeCanvasId?: string;
  metadata?: Record<string, unknown>;
}): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.patch<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER(phoneNumberRecordId),
    {
      ...(activeCanvasId !== undefined ? { activeCanvasId } : {}),
      ...(metadata ? { metadata } : {})
    }
  );
  return res.data;
};

// Meta's health and display name for one number, read again.
export const refreshWhatsAppNumberHealth = async (
  phoneNumberRecordId: string
): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.get<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_HEALTH(phoneNumberRecordId)
  );
  return res.data;
};

// Asks WhatsApp to review a new display name (owner/admin; numbers not on
// the WhatsApp Business app). Meta's refusal comes back as a plain 400.
export const changeWhatsAppDisplayName = async ({
  phoneNumberRecordId,
  name
}: {
  phoneNumberRecordId: string;
  name: string;
}): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.post<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_DISPLAY_NAME(
      phoneNumberRecordId
    ),
    { name }
  );
  return res.data;
};

// Finishes an approved name with the number's 6-digit PIN (never stored).
export const finishWhatsAppDisplayName = async ({
  phoneNumberRecordId,
  pin
}: {
  phoneNumberRecordId: string;
  pin: string;
}): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.post<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_DISPLAY_NAME_FINISH(
      phoneNumberRecordId
    ),
    { pin }
  );
  return res.data;
};

export const setDefaultWhatsAppPhoneNumber = async (
  phoneNumberRecordId: string
): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.post<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_SET_DEFAULT(
      phoneNumberRecordId
    )
  );
  return res.data;
};

export const activateWhatsAppPhoneNumber = async (
  phoneNumberRecordId: string
): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.post<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_ACTIVATE(phoneNumberRecordId)
  );
  return res.data;
};

export const deactivateWhatsAppPhoneNumber = async (
  phoneNumberRecordId: string
): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.post<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_DEACTIVATE(phoneNumberRecordId)
  );
  return res.data;
};

export const replaceWhatsAppPhoneNumber = async (
  phoneNumberRecordId: string
): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.post<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_REPLACE(phoneNumberRecordId)
  );
  return res.data;
};

/** Stop (or start again) adding contacts saved in the WhatsApp Business app. */
export const setPhoneContactsImport = async ({
  phoneNumberRecordId,
  enabled
}: {
  phoneNumberRecordId: string;
  enabled: boolean;
}): Promise<WhatsAppPhoneNumberResponse> => {
  const res = await api.patch<WhatsAppPhoneNumberResponse>(
    ORGANIZATION_ENDPOINTS.WHATSAPP_PHONE_NUMBER_PHONE_CONTACTS_IMPORT(
      phoneNumberRecordId
    ),
    { enabled }
  );
  return res.data;
};

export const getTeam = async (): Promise<TeamResponse> => {
  const res = await api.get<TeamResponse>(ORGANIZATION_ENDPOINTS.TEAM);
  return res.data;
};

// The caller's own role and effective grants in the active organization.
// Needs no permission beyond being a member.
export const getCurrentMembership = async (): Promise<CurrentMembership> => {
  const res = await api.get<MyMembershipResponse>(
    ORGANIZATION_ENDPOINTS.MY_MEMBERSHIP
  );
  const { membership, permissionSchema } = res.data.data;
  return {
    role: membership.role,
    effectivePermissionGrants: membership.effectivePermissionGrants ?? [],
    permissionSchema
  };
};

/** Emails an invite (201), or sends it again for the same email (200). */
export const inviteTeamMember = async (
  payload: TeamInvitePayload
): Promise<TeamInviteResponse> => {
  const res = await api.post<TeamInviteResponse>(
    ORGANIZATION_ENDPOINTS.TEAM_INVITES,
    payload
  );
  return res.data;
};

export const getTeamInvites = async (): Promise<TeamInvitesResponse> => {
  const res = await api.get<TeamInvitesResponse>(
    ORGANIZATION_ENDPOINTS.TEAM_INVITES
  );
  return res.data;
};

/** At most once a minute and 10 times in all (429 with a message). */
export const resendTeamInvite = async (
  inviteId: string
): Promise<TeamInviteResponse> => {
  const res = await api.post<TeamInviteResponse>(
    ORGANIZATION_ENDPOINTS.TEAM_INVITE_RESEND(inviteId)
  );
  return res.data;
};

export const cancelTeamInvite = async (
  inviteId: string
): Promise<TeamInviteResponse> => {
  const res = await api.delete<TeamInviteResponse>(
    ORGANIZATION_ENDPOINTS.TEAM_INVITE(inviteId)
  );
  return res.data;
};

/** Owner only. */
export const getTrialAvailability =
  async (): Promise<TrialAvailabilityResponse> => {
    const res = await api.get<TrialAvailabilityResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_TRIAL_AVAILABILITY
    );
    return res.data;
  };

export const removeTeamMember = async (membershipId: string): Promise<void> => {
  await api.delete(ORGANIZATION_ENDPOINTS.TEAM_MEMBER(membershipId));
};

export const updateTeamMemberPermissions = async ({
  membershipId,
  permissionAccess
}: {
  membershipId: string;
  permissionAccess: PermissionAccessState;
}): Promise<void> => {
  await api.patch(
    ORGANIZATION_ENDPOINTS.TEAM_MEMBER_PERMISSIONS(membershipId),
    { permissionAccess }
  );
};

/** `period` is left out unless chosen: monthly. */
export const purchaseSubscription = async (payload: {
  tier: "basic" | "pro";
  period?: BillingPeriod;
}): Promise<SubscribeResponse> => {
  const res = await api.post<SubscribeResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_SUBSCRIBE,
    payload
  );
  return res.data;
};

export const startFreeTrial = async (payload: {
  tier: "basic" | "pro";
}): Promise<StartTrialResponse> => {
  const res = await api.post<StartTrialResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_START_TRIAL,
    payload
  );
  return res.data;
};

/** `period` left out keeps how often they pay now. */
export const changeSubscriptionPlan = async (payload: {
  tier: "basic" | "pro";
  period?: BillingPeriod;
}): Promise<ChangePlanResponse> => {
  const res = await api.post<ChangePlanResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_CHANGE_PLAN,
    payload
  );
  return res.data;
};

// What a plan change costs before it's approved (owners).
export const previewPlanChange = async (
  tier: "basic" | "pro"
): Promise<PlanChangePreviewResponse> => {
  const res = await api.get<PlanChangePreviewResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_CHANGE_PLAN_PREVIEW,
    { params: { tier } }
  );
  return res.data;
};

export const getBillingProfile = async (): Promise<BillingProfileResponse> => {
  const res = await api.get<BillingProfileResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_PROFILE
  );
  return res.data;
};

export const updateBillingProfile = async (
  payload: BillingProfile
): Promise<BillingProfileResponse> => {
  const res = await api.patch<BillingProfileResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_PROFILE,
    payload
  );
  return res.data;
};

export const getBillingHistory = async (): Promise<BillingHistoryResponse> => {
  const res = await api.get<BillingHistoryResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_HISTORY
  );
  return res.data;
};

export const syncBillingSubscription =
  async (): Promise<SyncSubscriptionResponse> => {
    const res = await api.post<SyncSubscriptionResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_SYNC
    );
    return res.data;
  };

export const cancelSubscription =
  async (): Promise<CancelSubscriptionResponse> => {
    const res = await api.post<CancelSubscriptionResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_CANCEL
    );
    return res.data;
  };

export const resumeSubscription =
  async (): Promise<ResumeSubscriptionResponse> => {
    const res = await api.post<ResumeSubscriptionResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_RESUME
    );
    return res.data;
  };

// Basic, Pro and Enterprise with prices and limits (any member).
export const getBillingPlans = async (): Promise<BillingPlansResponse> => {
  const res = await api.get<BillingPlansResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_PLANS
  );
  return res.data;
};

// The payments coming up (owners).
export const getBillingSummary = async (): Promise<BillingSummaryResponse> => {
  const res = await api.get<BillingSummaryResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_SUMMARY
  );
  return res.data;
};

// What adding the Store add-on costs now (owners).
export const getStoreAddonOffer =
  async (): Promise<StoreAddonOfferResponse> => {
    const res = await api.get<StoreAddonOfferResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_STORE_ADDON_OFFER
    );
    return res.data;
  };

// The Store add-on: its own subscription, renewing with the plan.
export const startStoreAddon = async (): Promise<StartStoreAddonResponse> => {
  const res = await api.post<StartStoreAddonResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_STORE_ADDON
  );
  return res.data;
};

export const cancelStoreAddon = async (): Promise<CancelStoreAddonResponse> => {
  const res = await api.post<CancelStoreAddonResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_STORE_ADDON_CANCEL
  );
  return res.data;
};

export const syncStoreAddon = async (): Promise<SyncStoreAddonResponse> => {
  const res = await api.post<SyncStoreAddonResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_STORE_ADDON_SYNC
  );
  return res.data;
};

// "Not now" on the offer to add back what cancelling the plan stopped.
export const dismissAddOnsToRestore = async (): Promise<{
  status: string;
  data: { addOnsToRestore: null };
}> => {
  const res = await api.post(
    ORGANIZATION_ENDPOINTS.BILLING_ADD_ONS_TO_RESTORE_DISMISS
  );
  return res.data;
};

// Contact packs: +5,000 contacts each, renewing with the plan (owners).
export const getContactPackOffer = async (
  quantity?: number
): Promise<ContactPackOfferResponse> => {
  const res = await api.get<ContactPackOfferResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_CONTACT_PACKS,
    { params: typeof quantity === "number" ? { quantity } : undefined }
  );
  return res.data;
};

/** How many packs from now on: a checkout to pay. */
export const startContactPacks = async (
  quantity: number
): Promise<StartContactPacksResponse> => {
  const res = await api.post<StartContactPacksResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_CONTACT_PACKS,
    { quantity }
  );
  return res.data;
};

/** Stop them renewing; they keep working until their paid days end. */
export const removeContactPacks =
  async (): Promise<RemoveContactPacksResponse> => {
    const res = await api.post<RemoveContactPacksResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_CONTACT_PACKS,
      { quantity: 0 }
    );
    return res.data;
  };

export const syncContactPacks = async (): Promise<SyncContactPacksResponse> => {
  const res = await api.post<SyncContactPacksResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_CONTACT_PACKS_SYNC
  );
  return res.data;
};

export const listInvoices = async (): Promise<InvoicesResponse> => {
  const res = await api.get<InvoicesResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_INVOICES
  );
  return res.data;
};

export const downloadInvoicePdf = async (invoiceId: string): Promise<Blob> => {
  const res = await api.get(
    ORGANIZATION_ENDPOINTS.BILLING_INVOICE_PDF(invoiceId),
    { responseType: "blob" }
  );
  return res.data as Blob;
};

export const retryInvoice = async (
  invoiceId: string
): Promise<RetryInvoiceResponse> => {
  const res = await api.post<RetryInvoiceResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_INVOICE_RETRY(invoiceId)
  );
  return res.data;
};

export const getAiTokenPackages =
  async (): Promise<AiTokenPackagesResponse> => {
    const res = await api.get<AiTokenPackagesResponse>(
      ORGANIZATION_ENDPOINTS.BILLING_AI_TOKEN_PACKAGES
    );
    return res.data;
  };

export const getAiTokenUsage = async (): Promise<AiTokenUsageResponse> => {
  const res = await api.get<AiTokenUsageResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_AI_TOKEN_USAGE
  );
  return res.data;
};

export const topupAiTokens = async (
  packageId: string
): Promise<AiTokenTopupResponse> => {
  const res = await api.post<AiTokenTopupResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_AI_TOKEN_TOPUP,
    { packageId }
  );
  return res.data;
};

export const verifyAiTokenTopup = async (
  payload: VerifyAiTokenTopupPayload
): Promise<VerifyAiTokenTopupResponse> => {
  const res = await api.post<VerifyAiTokenTopupResponse>(
    ORGANIZATION_ENDPOINTS.BILLING_AI_TOKEN_TOPUP_VERIFY,
    payload
  );
  return res.data;
};

export const getSupportRequests = async (
  params: { page?: number; limit?: number; status?: string } = {}
): Promise<SupportRequestsResponse> => {
  const res = await api.get<SupportRequestsResponse>(
    ORGANIZATION_ENDPOINTS.SUPPORT_REQUESTS,
    { params }
  );
  return res.data;
};

/** The customer writes back on a request; a resolved one reopens. */
export const replyToSupportRequest = async ({
  supportRequestId,
  message
}: {
  supportRequestId: string;
  message: string;
}): Promise<SupportRequestResponse> => {
  const res = await api.post<SupportRequestResponse>(
    ORGANIZATION_ENDPOINTS.SUPPORT_REQUEST_REPLIES(supportRequestId),
    { message }
  );
  return res.data;
};

export const createSupportRequest = async (
  payload: CreateSupportRequestPayload
): Promise<SupportRequestResponse> => {
  const formData = new FormData();
  formData.append("category", payload.category || "other");
  formData.append("priority", payload.priority || "normal");
  formData.append("subject", payload.subject);
  formData.append("message", payload.message);
  payload.images?.forEach((image) => formData.append("images", image));

  const res = await api.post<SupportRequestResponse>(
    ORGANIZATION_ENDPOINTS.SUPPORT_REQUESTS,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data"
      }
    }
  );
  return res.data;
};
