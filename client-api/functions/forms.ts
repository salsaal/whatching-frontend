import api from "../axiosInstance";
import { FORM_ENDPOINTS } from "../endpoints";
import type { ApiResponse } from "../types/api";
import type {
  FormAnswersResponse,
  FormContent,
  FormKind,
  FormResponse,
  FormsListResponse,
  PublishFormResponse,
  ReadyMadeFormsResponse
} from "../types/forms.type";

/** Every form, and whether the plan has Forms (Basic doesn't). */
export const listForms = async (): Promise<FormsListResponse> => {
  const res = await api.get<FormsListResponse>(FORM_ENDPOINTS.LIST);
  return res.data;
};

export const listReadyMadeForms = async (): Promise<ReadyMadeFormsResponse> => {
  const res = await api.get<ReadyMadeFormsResponse>(FORM_ENDPOINTS.READY_MADE);
  return res.data;
};

/** A draft from a ready-made form (or a blank one). */
export const createForm = async (payload: {
  kind: FormKind;
  name?: string;
}): Promise<FormResponse> => {
  const res = await api.post<FormResponse>(FORM_ENDPOINTS.LIST, payload);
  return res.data;
};

export const getForm = async (formId: string): Promise<FormResponse> => {
  const res = await api.get<FormResponse>(FORM_ENDPOINTS.BY_ID(formId));
  return res.data;
};

/** A 400 carries a plain message to show as is. */
export const updateForm = async (
  formId: string,
  payload: Partial<FormContent>
): Promise<FormResponse> => {
  const res = await api.patch<FormResponse>(
    FORM_ENDPOINTS.BY_ID(formId),
    payload
  );
  return res.data;
};

export const publishForm = async (
  formId: string
): Promise<PublishFormResponse> => {
  const res = await api.post<PublishFormResponse>(
    FORM_ENDPOINTS.PUBLISH(formId)
  );
  return res.data;
};

export const retireForm = async (formId: string): Promise<FormResponse> => {
  const res = await api.post<FormResponse>(FORM_ENDPOINTS.RETIRE(formId));
  return res.data;
};

/** Only a form never published; others answer 409 ("…only be retired"). */
export const deleteForm = async (formId: string): Promise<void> => {
  await api.delete(FORM_ENDPOINTS.BY_ID(formId));
};

/** Sends a published form in a chat whose 24-hour window is open. */
export const sendForm = async (
  formId: string,
  conversationId: string
): Promise<ApiResponse> => {
  const res = await api.post<ApiResponse>(FORM_ENDPOINTS.SEND(formId), {
    conversationId
  });
  return res.data;
};

/** Newest first, 50 at a time; `before` is the previous page's cursor. */
export const listFormAnswers = async (
  formId: string,
  before?: string | null
): Promise<FormAnswersResponse> => {
  const res = await api.get<FormAnswersResponse>(
    FORM_ENDPOINTS.RESPONSES(formId),
    { params: before ? { before } : undefined }
  );
  return res.data;
};

/** Every answer as a CSV file, made on the server. */
export const exportFormAnswers = async (
  formId: string
): Promise<{ blob: Blob; filename: string }> => {
  const res = await api.get<Blob>(FORM_ENDPOINTS.EXPORT(formId), {
    responseType: "blob"
  });
  const disposition = String(res.headers?.["content-disposition"] || "");
  const filename =
    disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] ||
    "form-answers.csv";
  return { blob: res.data, filename };
};
