import api from "../axiosInstance";
import { MEDIA_ENDPOINTS } from "../endpoints";
import {
  BulkDeleteMediaResponse,
  MediaFileType,
  MediaResponse,
  SingleMediaResponse
} from "../types/media.type";

/** The server's largest page; the library loads page by page at this size. */
export const MEDIA_PAGE_SIZE = 100;

/** The server's limit on files in one upload request. */
export const MEDIA_UPLOAD_BATCH_SIZE = 10;

export interface GetMediaParams {
  page?: number;
  limit?: number;
  /** Search by file name (server side). */
  q?: string;
  /** Only this type; with limit 1, pagination.total is its count. */
  fileType?: MediaFileType;
}

export const getAllMedia = async ({
  page = 1,
  limit = MEDIA_PAGE_SIZE,
  q,
  fileType
}: GetMediaParams = {}): Promise<MediaResponse> => {
  const res = await api.get<MediaResponse>(MEDIA_ENDPOINTS.GET_ALL, {
    params: {
      page,
      limit,
      ...(q?.trim() ? { q: q.trim() } : {}),
      ...(fileType ? { fileType } : {})
    }
  });
  return res.data;
};

export const uploadMedia = async (
  files: File[],
  options: { onProgress?: (percent: number) => void } = {}
): Promise<MediaResponse> => {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));

  const res = await api.post<MediaResponse>(MEDIA_ENDPOINTS.UPLOAD, formData, {
    headers: {
      "Content-Type": "multipart/form-data"
    },
    onUploadProgress: (event) => {
      if (options.onProgress && event.total) {
        options.onProgress(Math.round((event.loaded * 100) / event.total));
      }
    }
  });
  return res.data;
};

export const getMediaById = async (
  mediaId: string
): Promise<SingleMediaResponse> => {
  const res = await api.get<SingleMediaResponse>(
    MEDIA_ENDPOINTS.GET_BY_ID(mediaId)
  );
  return res.data;
};

export const bulkDeleteMedia = async (
  mediaIds: string[]
): Promise<BulkDeleteMediaResponse> => {
  const res = await api.post<BulkDeleteMediaResponse>(
    MEDIA_ENDPOINTS.BULK_DELETE,
    { mediaIds }
  );
  return res.data;
};
