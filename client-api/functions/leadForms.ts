import api from "../axiosInstance";
import { LEAD_FORM_ENDPOINTS } from "../endpoints";
import type {
  LeadConnectResult,
  LeadFormWelcome,
  LeadFormWelcomeInput,
  LeadFormsOverview,
  LeadFormsReply,
  LeadPageResult,
  LeadsPage,
  LeadStatus
} from "../types/leadForms.type";

export const getLeadFormsOverview = async () =>
  (
    await api.get<LeadFormsReply<LeadFormsOverview>>(
      LEAD_FORM_ENDPOINTS.OVERVIEW
    )
  ).data;

export const listLeads = async (params: {
  status?: LeadStatus;
  formId?: string;
  before?: string;
  limit?: number;
}) =>
  (
    await api.get<LeadFormsReply<LeadsPage>>(LEAD_FORM_ENDPOINTS.LEADS, {
      params
    })
  ).data;

export const getContactLeads = async (subscriberId: string) =>
  (
    await api.get<LeadFormsReply<{ leads: LeadsPage["leads"] }>>(
      LEAD_FORM_ENDPOINTS.CONTACT(subscriberId)
    )
  ).data;

/** The code from the Facebook login popup. */
/** The token from Facebook's login popup (a user-token configuration). */
export const connectLeadForms = async (accessToken: string) =>
  (
    await api.post<LeadFormsReply<LeadConnectResult>>(
      LEAD_FORM_ENDPOINTS.CONNECT,
      { accessToken }
    )
  ).data;

export const connectLeadPages = async (pageIds: string[]) =>
  (
    await api.post<LeadFormsReply<{ results: LeadPageResult[] }>>(
      LEAD_FORM_ENDPOINTS.PAGES,
      { pageIds }
    )
  ).data;

export const disconnectLeadPage = async (pageId: string) =>
  (await api.delete<LeadFormsReply<unknown>>(LEAD_FORM_ENDPOINTS.PAGE(pageId)))
    .data;

export const refreshLeadForms = async (pageId: string) =>
  (
    await api.post<LeadFormsReply<{ forms: number }>>(
      LEAD_FORM_ENDPOINTS.REFRESH_FORMS(pageId)
    )
  ).data;

export const importPastLeads = async (formId: string) =>
  (
    await api.post<LeadFormsReply<{ started: boolean; max: number }>>(
      LEAD_FORM_ENDPOINTS.IMPORT(formId)
    )
  ).data;

export const addWaitingLeads = async () =>
  (
    await api.post<LeadFormsReply<{ queued: number }>>(
      LEAD_FORM_ENDPOINTS.ADD_WAITING
    )
  ).data;

/** Set or change a form's welcome message (the same drip is kept). */
export const setLeadFormWelcome = async (
  formId: string,
  input: LeadFormWelcomeInput
) =>
  (
    await api.put<LeadFormsReply<{ welcome: LeadFormWelcome }>>(
      LEAD_FORM_ENDPOINTS.WELCOME(formId),
      input
    )
  ).data;

/** Turn it off: the drip ends. */
export const removeLeadFormWelcome = async (formId: string) =>
  (
    await api.delete<LeadFormsReply<{ welcome: null }>>(
      LEAD_FORM_ENDPOINTS.WELCOME(formId)
    )
  ).data;
