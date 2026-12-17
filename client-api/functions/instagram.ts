import api from "../axiosInstance";
import { INSTAGRAM_ENDPOINTS } from "../endpoints";
import {
  ConnectInstagramLoginPayload,
  InstagramAutomationLogsResponse,
  InstagramAutomationSettingsPatch,
  InstagramAutomationSettingsResponse,
  InstagramCanvasDetailResponse,
  InstagramCanvasDraftSaveResponse,
  InstagramCanvasPublishResponse,
  InstagramCanvasRecord,
  InstagramCanvasStarter,
  InstagramCanvasState,
  InstagramCanvasValidationResponse,
  InstagramCanvasVersionsResponse,
  InstagramCanvasesResponse,
  InstagramCommentRulePayload,
  InstagramCommentRuleResponse,
  InstagramCommentRulesResponse,
  InstagramConnectResponse,
  InstagramActivityResponse,
  InstagramMediaResponse,
  InstagramMediaSyncResponse,
  InstagramOverviewResponse,
  InstagramStatusResponse,
  InstagramSyncResponse
} from "../types/instagram.type";

const compactParams = (params: object = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => {
      if (value === undefined || value === null || value === "") return false;
      if (value === "all") return false;
      return true;
    })
  );

export const getInstagramStatus =
  async (): Promise<InstagramStatusResponse> => {
    const res = await api.get<InstagramStatusResponse>(
      INSTAGRAM_ENDPOINTS.STATUS
    );
    return res.data;
  };

export const getInstagramAutomationSettings =
  async (): Promise<InstagramAutomationSettingsResponse> => {
    const res = await api.get<InstagramAutomationSettingsResponse>(
      INSTAGRAM_ENDPOINTS.SETTINGS
    );
    return res.data;
  };

export const updateInstagramAutomationSettings = async (
  payload: InstagramAutomationSettingsPatch
): Promise<InstagramAutomationSettingsResponse> => {
  const res = await api.patch<InstagramAutomationSettingsResponse>(
    INSTAGRAM_ENDPOINTS.SETTINGS,
    payload
  );
  return res.data;
};

export const connectInstagramLogin = async (
  payload: ConnectInstagramLoginPayload
): Promise<InstagramConnectResponse> => {
  const res = await api.post<InstagramConnectResponse>(
    INSTAGRAM_ENDPOINTS.CONNECT_LOGIN,
    payload
  );
  return res.data;
};

export const syncInstagramStatus = async (): Promise<InstagramSyncResponse> => {
  const res = await api.post<InstagramSyncResponse>(INSTAGRAM_ENDPOINTS.SYNC);
  return res.data;
};

export const disconnectInstagram =
  async (): Promise<InstagramConnectResponse> => {
    const res = await api.post<InstagramConnectResponse>(
      INSTAGRAM_ENDPOINTS.DISCONNECT
    );
    return res.data;
  };

export const getInstagramMedia = async (
  params: {
    page?: number;
    limit?: number;
    mediaType?: string;
    mediaProductType?: string;
    search?: string;
  } = {}
): Promise<InstagramMediaResponse> => {
  const res = await api.get<InstagramMediaResponse>(INSTAGRAM_ENDPOINTS.MEDIA, {
    params: compactParams(params)
  });
  return res.data;
};

export const syncInstagramMedia = async (
  params: { limit?: number; after?: string } = {}
): Promise<InstagramMediaSyncResponse> => {
  const res = await api.post(INSTAGRAM_ENDPOINTS.MEDIA_SYNC, undefined, {
    params: compactParams(params)
  });
  return res.data;
};

export const getInstagramCanvases =
  async (): Promise<InstagramCanvasesResponse> => {
    const res = await api.get<InstagramCanvasesResponse>(
      INSTAGRAM_ENDPOINTS.CANVASES
    );
    return res.data;
  };

export const createInstagramCanvas = async (
  payload: { name?: string; starter?: "starter" | "blank" } = {}
): Promise<{ status: string; data: { canvas: InstagramCanvasRecord } }> => {
  const res = await api.post<{
    status: string;
    data: { canvas: InstagramCanvasRecord };
  }>(INSTAGRAM_ENDPOINTS.CANVASES, payload);
  return res.data;
};

/** "Starter template" and "Blank" for a new flow, like the bot's. */
export const listInstagramCanvasStarters = async (): Promise<
  InstagramCanvasStarter[]
> => {
  const res = await api.get<{
    status: string;
    data: InstagramCanvasStarter[] | { starters: InstagramCanvasStarter[] };
  }>(INSTAGRAM_ENDPOINTS.CANVAS_STARTERS);
  const data = res.data.data;
  return Array.isArray(data) ? data : data?.starters || [];
};

/** Creates a flow from a starter; the server builds its blocks. */
export const createInstagramCanvasFromStarter = async ({
  name,
  starter
}: {
  name?: string;
  starter: InstagramCanvasStarter;
}): Promise<string> => {
  const created = await createInstagramCanvas({
    ...(name ? { name } : {}),
    starter: starter.id === "blank" ? "blank" : "starter"
  });
  const canvasId = created.data?.canvas?._id;
  if (!canvasId) throw new Error("The flow wasn't created. Please try again.");
  return canvasId;
};

export const getInstagramCanvas = async (
  canvasId: string
): Promise<InstagramCanvasDetailResponse> => {
  const res = await api.get<InstagramCanvasDetailResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_BY_ID(canvasId)
  );
  return res.data;
};

export const updateInstagramCanvas = async ({
  canvasId,
  name
}: {
  canvasId: string;
  name: string;
}): Promise<{ status: string; data: { canvas: InstagramCanvasRecord } }> => {
  const res = await api.patch<{
    status: string;
    data: { canvas: InstagramCanvasRecord };
  }>(INSTAGRAM_ENDPOINTS.CANVAS_BY_ID(canvasId), { name });
  return res.data;
};

// baseRevision is the draftRevision the editor last received; a save on
// top of someone else's newer one comes back as 409 DRAFT_CONFLICT.
export const saveInstagramCanvasDraftById = async ({
  canvasId,
  draftState,
  baseRevision
}: {
  canvasId: string;
  draftState: InstagramCanvasState;
  baseRevision?: number;
}): Promise<InstagramCanvasDraftSaveResponse> => {
  const res = await api.put<InstagramCanvasDraftSaveResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_DRAFT_BY_ID(canvasId),
    { draftState, baseRevision }
  );
  return res.data;
};

// Checks the draft on screen when one is sent, else the saved draft.
export const validateInstagramCanvasById = async (
  canvasId: string,
  draftState?: InstagramCanvasState
): Promise<InstagramCanvasValidationResponse> => {
  const res = await api.post<InstagramCanvasValidationResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_VALIDATE_BY_ID(canvasId),
    draftState ? { draftState } : {}
  );
  return res.data;
};

// Saves and applies in one request. Blocking problems come back as 400
// FLOW_INVALID with details.issues.
export const publishInstagramCanvasById = async ({
  canvasId,
  draftState,
  baseRevision
}: {
  canvasId: string;
  draftState?: InstagramCanvasState;
  baseRevision?: number;
}): Promise<InstagramCanvasPublishResponse> => {
  const res = await api.post<InstagramCanvasPublishResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_PUBLISH_BY_ID(canvasId),
    draftState ? { draftState, baseRevision } : { baseRevision }
  );
  return res.data;
};

// Resets the draft to the version customers get. Answers like a draft save.
export const discardInstagramCanvasDraftById = async ({
  canvasId,
  baseRevision
}: {
  canvasId: string;
  baseRevision?: number;
}): Promise<InstagramCanvasDraftSaveResponse> => {
  const res = await api.post<InstagramCanvasDraftSaveResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_DISCARD_BY_ID(canvasId),
    { baseRevision }
  );
  return res.data;
};

export const listInstagramCanvasVersions = async (
  canvasId: string
): Promise<InstagramCanvasVersionsResponse> => {
  const res = await api.get<InstagramCanvasVersionsResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_VERSIONS_BY_ID(canvasId)
  );
  return res.data;
};

// Copies an applied version into the draft; customers keep the current
// version until the next Apply. Answers like a draft save.
export const restoreInstagramCanvasVersionById = async ({
  canvasId,
  versionId,
  baseRevision
}: {
  canvasId: string;
  versionId: string;
  baseRevision?: number;
}): Promise<InstagramCanvasDraftSaveResponse> => {
  const res = await api.post<InstagramCanvasDraftSaveResponse>(
    INSTAGRAM_ENDPOINTS.CANVAS_VERSION_RESTORE_BY_ID(canvasId, versionId),
    { baseRevision }
  );
  return res.data;
};

export const updateInstagramCanvasStatus = async ({
  canvasId,
  status
}: {
  canvasId: string;
  status: "active" | "inactive";
}): Promise<{ status: string; data: { canvas: InstagramCanvasRecord } }> => {
  const res = await api.post<{
    status: string;
    data: { canvas: InstagramCanvasRecord };
  }>(INSTAGRAM_ENDPOINTS.CANVAS_STATUS_BY_ID(canvasId), {
    action: status === "active" ? "activate" : "deactivate"
  });
  return res.data;
};

export const deleteInstagramCanvas = async (
  canvasId: string
): Promise<{ status: string; data: { canvas: InstagramCanvasRecord } }> => {
  const res = await api.delete<{
    status: string;
    data: { canvas: InstagramCanvasRecord };
  }>(INSTAGRAM_ENDPOINTS.CANVAS_BY_ID(canvasId));
  return res.data;
};

export const getInstagramCommentRules = async (
  params: { page?: number; limit?: number; status?: string } = {}
): Promise<InstagramCommentRulesResponse> => {
  const res = await api.get<InstagramCommentRulesResponse>(
    INSTAGRAM_ENDPOINTS.COMMENT_RULES,
    { params: compactParams(params) }
  );
  return res.data;
};

export const createInstagramCommentRule = async (
  payload: InstagramCommentRulePayload
): Promise<InstagramCommentRuleResponse> => {
  const res = await api.post<InstagramCommentRuleResponse>(
    INSTAGRAM_ENDPOINTS.COMMENT_RULES,
    payload
  );
  return res.data;
};

export const updateInstagramCommentRule = async ({
  ruleId,
  payload
}: {
  ruleId: string;
  payload: Partial<InstagramCommentRulePayload>;
}): Promise<InstagramCommentRuleResponse> => {
  const res = await api.patch<InstagramCommentRuleResponse>(
    INSTAGRAM_ENDPOINTS.COMMENT_RULE_BY_ID(ruleId),
    payload
  );
  return res.data;
};

export const enableInstagramCommentRule = async (
  ruleId: string
): Promise<InstagramCommentRuleResponse> => {
  const res = await api.post<InstagramCommentRuleResponse>(
    INSTAGRAM_ENDPOINTS.COMMENT_RULE_ENABLE(ruleId)
  );
  return res.data;
};

export const disableInstagramCommentRule = async (
  ruleId: string
): Promise<InstagramCommentRuleResponse> => {
  const res = await api.post<InstagramCommentRuleResponse>(
    INSTAGRAM_ENDPOINTS.COMMENT_RULE_DISABLE(ruleId)
  );
  return res.data;
};

export const deleteInstagramCommentRule = async (
  ruleId: string
): Promise<InstagramCommentRuleResponse> => {
  const res = await api.delete<InstagramCommentRuleResponse>(
    INSTAGRAM_ENDPOINTS.COMMENT_RULE_BY_ID(ruleId)
  );
  return res.data;
};

export const getInstagramAutomationLogs = async (
  params: {
    page?: number;
    limit?: number;
    ruleId?: string;
    status?: string;
  } = {}
): Promise<InstagramAutomationLogsResponse> => {
  const res = await api.get<InstagramAutomationLogsResponse>(
    INSTAGRAM_ENDPOINTS.AUTOMATION_LOGS,
    { params: compactParams(params) }
  );
  return res.data;
};

/** Instagram Home: connection state and this week's counts. */
export const getInstagramOverview =
  async (): Promise<InstagramOverviewResponse> => {
    const res = await api.get<InstagramOverviewResponse>(
      INSTAGRAM_ENDPOINTS.OVERVIEW
    );
    return res.data;
  };

/** What the automation did, newest first; `before` is the last nextBefore. */
export const getInstagramActivity = async (
  params: { type?: "comments" | "dms"; before?: string; limit?: number } = {}
): Promise<InstagramActivityResponse> => {
  const res = await api.get<InstagramActivityResponse>(
    INSTAGRAM_ENDPOINTS.ACTIVITY,
    { params: compactParams(params) }
  );
  return res.data;
};
