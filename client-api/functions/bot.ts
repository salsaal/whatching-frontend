import api from "../axiosInstance";
import { BOT_ENDPOINTS, BROADCAST_ENDPOINTS } from "../endpoints";
import {
  BotCanvasDraftState,
  BotCanvasResponse,
  BotCanvasValidateResponse,
  BotCanvasVersionsResponse,
  BotCanvasValidation,
  BotDraftConflictDetails,
  BotFlowIssue,
  BotCanvasTriggersResponse,
  BotCanvasesResponse,
  BotCanvasStarter,
  BotCanvasStartersResponse,
  BotSettingsPatch,
  BotSettingsResponse,
  BotStatusResponse,
  KnowledgeChunkResponse,
  KnowledgeChunksResponse,
  KnowledgeSourceResponse,
  KnowledgeSearchTestResponse,
  KnowledgeSourcesResponse
} from "../types/bot.type";
import { ApiResponse } from "../types/api";

export const getBotSettings = async (): Promise<BotSettingsResponse> => {
  const res = await api.get<BotSettingsResponse>(BOT_ENDPOINTS.SETTINGS);
  return res.data;
};

export const updateBotSettings = async (
  payload: BotSettingsPatch
): Promise<BotSettingsResponse> => {
  const res = await api.patch<BotSettingsResponse>(
    BOT_ENDPOINTS.SETTINGS,
    payload
  );
  return res.data;
};

export const getBotCanvasDraft = async (): Promise<BotCanvasResponse> => {
  const res = await api.get<BotCanvasResponse>(BOT_ENDPOINTS.CANVAS_DRAFT);
  return res.data;
};

export const saveBotCanvasDraft = async (
  draftState: BotCanvasDraftState
): Promise<BotCanvasResponse> => {
  const res = await api.put<BotCanvasResponse>(BOT_ENDPOINTS.CANVAS_DRAFT, {
    draftState
  });
  return res.data;
};

export const validateBotCanvas = async (
  draftState?: BotCanvasDraftState
): Promise<ApiResponse> => {
  const res = await api.post<ApiResponse>(
    BOT_ENDPOINTS.CANVAS_VALIDATE,
    draftState ? { draftState } : undefined
  );
  return res.data;
};

export const publishBotCanvasDraft = async (
  draftState?: BotCanvasDraftState
): Promise<BotCanvasResponse> => {
  const res = await api.post<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_PUBLISH,
    draftState ? { draftState } : undefined
  );
  return res.data;
};

export const getBotCanvasPublished = async (): Promise<BotCanvasResponse> => {
  const res = await api.get<BotCanvasResponse>(BOT_ENDPOINTS.CANVAS_PUBLISHED);
  return res.data;
};

// Served under broadcasts:manage (the /bot copy needs flows:manage), since
// every caller is a broadcast or template quick-reply picker. A 404 means
// the organization has no published bot flow yet.
export const getBotCanvasTriggers = async (
  phoneNumberId?: string
): Promise<BotCanvasTriggersResponse> => {
  const res = await api.get<BotCanvasTriggersResponse>(
    BROADCAST_ENDPOINTS.FLOW_TRIGGERS,
    { params: phoneNumberId ? { phoneNumberId } : {} }
  );
  return res.data;
};

// The same list from the bot's own route (flows:manage), for screens that
// change bot behaviour, like the ad reply. A 404 means no published flow.
export const getBotFlowTriggers =
  async (): Promise<BotCanvasTriggersResponse> => {
    const res = await api.get<BotCanvasTriggersResponse>(
      BOT_ENDPOINTS.CANVAS_PUBLISHED,
      { params: { view: "triggerKeys" } }
    );
    return res.data;
  };

export const isNoPublishedFlowError = (error: unknown) =>
  (error as { response?: { status?: number } } | null)?.response?.status ===
  404;

export const NO_PUBLISHED_FLOW_MESSAGE =
  "Activate a bot flow to route quick replies to it";

export const listBotCanvases = async (): Promise<BotCanvasesResponse> => {
  const res = await api.get<BotCanvasesResponse>(BOT_ENDPOINTS.CANVASES);
  return res.data;
};

export const createBotCanvas = async (
  payload: { name?: string } = {}
): Promise<BotCanvasResponse> => {
  const res = await api.post<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVASES,
    payload
  );
  return res.data;
};

/** The ways to begin a new flow: Starter template and Blank. */
export const listBotCanvasStarters = async (): Promise<BotCanvasStarter[]> => {
  const res = await api.get<BotCanvasStartersResponse>(
    BOT_ENDPOINTS.CANVAS_STARTERS
  );
  const data = res.data.data;
  return Array.isArray(data) ? data : data?.starters || [];
};

/**
 * Creates a flow and saves the starter's blocks as its draft, so the editor
 * opens on them.
 */
export const createBotCanvasFromStarter = async ({
  name,
  starter
}: {
  name?: string;
  starter: BotCanvasStarter;
}): Promise<string> => {
  const created = await createBotCanvas(name ? { name } : {});
  const canvas = created.data?.canvas;
  const canvasId = canvas?._id || created.data?.canvasId;
  if (!canvasId) throw new Error("The flow wasn't created. Please try again.");
  const revision =
    created.data?.draftRevision ??
    (typeof canvas?.draftRevision === "number"
      ? canvas.draftRevision
      : undefined);
  await saveBotCanvasDraftById({
    canvasId,
    baseRevision: revision,
    draftState: {
      version: canvas?.draftState?.version ?? 1,
      nodes: starter.state.nodes,
      edges: starter.state.edges,
      defaultTriggerKey: starter.state.defaultTriggerKey
    }
  });
  return canvasId;
};

export const getBotCanvas = async (
  canvasId: string
): Promise<BotCanvasResponse> => {
  const res = await api.get<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_BY_ID(canvasId)
  );
  return res.data;
};

export const updateBotCanvas = async ({
  canvasId,
  name
}: {
  canvasId: string;
  name: string;
}): Promise<BotCanvasResponse> => {
  const res = await api.patch<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_BY_ID(canvasId),
    { name }
  );
  return res.data;
};

// Every write carries baseRevision (the draftRevision from the last load or
// write). The backend answers 409 DRAFT_CONFLICT if someone saved in between.
export const saveBotCanvasDraftById = async ({
  canvasId,
  draftState,
  baseRevision
}: {
  canvasId: string;
  draftState: BotCanvasDraftState;
  baseRevision?: number;
}): Promise<BotCanvasResponse> => {
  const res = await api.put<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_DRAFT_BY_ID(canvasId),
    { draftState, baseRevision }
  );
  return res.data;
};

// Checks the saved draft, not the one in the editor.
export const validateBotCanvasById = async (
  canvasId: string
): Promise<BotCanvasValidateResponse> => {
  const res = await api.post<BotCanvasValidateResponse>(
    BOT_ENDPOINTS.CANVAS_VALIDATE_BY_ID(canvasId)
  );
  return res.data;
};

// One call saves, checks and makes the flow live. A flow with problems comes
// back as 400 FLOW_INVALID (see getFlowInvalid).
export const publishBotCanvasDraftById = async ({
  canvasId,
  draftState,
  baseRevision
}: {
  canvasId: string;
  draftState: BotCanvasDraftState;
  baseRevision?: number;
}): Promise<BotCanvasResponse> => {
  const res = await api.post<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_PUBLISH_BY_ID(canvasId),
    { draftState, baseRevision }
  );
  return res.data;
};

// Resets the draft to the live version. Answers like a draft save.
export const discardBotCanvasDraftById = async ({
  canvasId,
  baseRevision
}: {
  canvasId: string;
  baseRevision?: number;
}): Promise<BotCanvasResponse> => {
  const res = await api.post<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_DISCARD_DRAFT_BY_ID(canvasId),
    { baseRevision }
  );
  return res.data;
};

export const listBotCanvasVersions = async (
  canvasId: string
): Promise<BotCanvasVersionsResponse> => {
  const res = await api.get<BotCanvasVersionsResponse>(
    BOT_ENDPOINTS.CANVAS_VERSIONS_BY_ID(canvasId)
  );
  return res.data;
};

// Copies a version that went live into the draft; the live flow is
// unchanged until the next go-live. Answers like a draft save.
export const restoreBotCanvasVersionById = async ({
  canvasId,
  versionId,
  baseRevision
}: {
  canvasId: string;
  versionId: string;
  baseRevision?: number;
}): Promise<BotCanvasResponse> => {
  const res = await api.post<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_VERSION_RESTORE_BY_ID(canvasId, versionId),
    { baseRevision }
  );
  return res.data;
};

type ApiErrorBody = {
  code?: string;
  message?: string;
  details?: unknown;
};

const getApiErrorBody = (error: unknown): ApiErrorBody | undefined =>
  (error as { response?: { data?: ApiErrorBody } } | null)?.response?.data;

export const getApiErrorMessage = (error: unknown, fallback: string) =>
  getApiErrorBody(error)?.message || fallback;

/** The 409 raised when someone else saved this flow after you loaded it. */
export const getDraftConflict = (
  error: unknown
): { message: string; details: BotDraftConflictDetails } | null => {
  const body = getApiErrorBody(error);
  if (body?.code !== "DRAFT_CONFLICT") return null;
  const details = body.details as Partial<BotDraftConflictDetails> | undefined;
  if (typeof details?.draftRevision !== "number") return null;
  return {
    message: body.message || "Someone changed this flow after you opened it.",
    details: details as BotDraftConflictDetails
  };
};

/** The 400 raised when going live with problems; `issues` says what. */
export const getFlowInvalid = (
  error: unknown
): { message: string; issues: BotFlowIssue[] } | null => {
  const body = getApiErrorBody(error);
  if (body?.code !== "FLOW_INVALID") return null;
  const details = body.details as Partial<BotCanvasValidation> | undefined;
  return {
    message: body.message || "Can't apply changes yet.",
    issues: Array.isArray(details?.issues) ? details.issues : []
  };
};

export const updateBotCanvasStatus = async ({
  canvasId,
  status
}: {
  canvasId: string;
  status: "active" | "inactive";
}): Promise<BotCanvasResponse> => {
  const res = await api.post<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_STATUS_BY_ID(canvasId),
    { action: status === "active" ? "activate" : "deactivate" }
  );
  return res.data;
};

export const archiveBotCanvas = async (
  canvasId: string
): Promise<BotCanvasResponse> => {
  const res = await api.delete<BotCanvasResponse>(
    BOT_ENDPOINTS.CANVAS_BY_ID(canvasId)
  );
  return res.data;
};

// Shows what the AI would read for a question. Retrieval only: nothing is
// sent and no AI tokens are used.
export const testKnowledgeSearch = async (payload: {
  query: string;
  limit?: number;
}): Promise<KnowledgeSearchTestResponse> => {
  const res = await api.post<KnowledgeSearchTestResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_SEARCH_TEST,
    payload
  );
  return res.data;
};

export const listKnowledgeSources =
  async (): Promise<KnowledgeSourcesResponse> => {
    const res = await api.get<KnowledgeSourcesResponse>(
      BOT_ENDPOINTS.KNOWLEDGE_SOURCES
    );
    return res.data;
  };

export const createKnowledgeTextSource = async (payload: {
  type: "text" | "faq";
  title: string;
  content?: string;
  faqEntries?: Array<{ question: string; answer: string }>;
}): Promise<KnowledgeSourceResponse> => {
  const res = await api.post<KnowledgeSourceResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_TEXT,
    payload
  );
  return res.data;
};

export const uploadKnowledgeSource = async (
  payload: FormData
): Promise<KnowledgeSourceResponse> => {
  const res = await api.post<KnowledgeSourceResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_UPLOAD,
    payload,
    {
      headers: {
        "Content-Type": "multipart/form-data"
      }
    }
  );
  return res.data;
};

export const deleteKnowledgeSource = async (
  sourceId: string
): Promise<ApiResponse> => {
  const res = await api.delete<ApiResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_SOURCE_BY_ID(sourceId)
  );
  return res.data;
};

export const toggleKnowledgeSource = async ({
  sourceId,
  disabled
}: {
  sourceId: string;
  disabled: boolean;
}): Promise<KnowledgeSourceResponse> => {
  const res = await api.patch<KnowledgeSourceResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_SOURCE_TOGGLE(sourceId),
    { disabled }
  );
  return res.data;
};

export const reingestKnowledgeSource = async (
  sourceId: string
): Promise<KnowledgeSourceResponse> => {
  const res = await api.post<KnowledgeSourceResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_REINGEST(sourceId)
  );
  return res.data;
};

export const listKnowledgeChunks = async (
  sourceId: string
): Promise<KnowledgeChunksResponse> => {
  const res = await api.get<KnowledgeChunksResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_CHUNKS(sourceId)
  );
  return res.data;
};

export const toggleKnowledgeChunk = async ({
  chunkId,
  disabled
}: {
  chunkId: string;
  disabled: boolean;
}): Promise<KnowledgeChunkResponse> => {
  const res = await api.patch<KnowledgeChunkResponse>(
    BOT_ENDPOINTS.KNOWLEDGE_CHUNK_BY_ID(chunkId),
    { disabled }
  );
  return res.data;
};

export const getBotStatus = async (): Promise<BotStatusResponse> => {
  const res = await api.get<BotStatusResponse>(BOT_ENDPOINTS.STATUS);
  return res.data;
};
