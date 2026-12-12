export type MediaFileType = "image" | "video" | "audio" | "document";

export interface MediaAsset {
  _id: string;
  orgId: string;
  name: string;
  fileType: MediaFileType;
  mimeType?: string;
  fileSize: number;
  cloudinaryUrl: string;
  metaHandle: string;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

export interface MediaPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface MediaResponse {
  status: string;
  /** Uploads: "3 files added." or "2 of 3 files added. 1 couldn't be added." */
  message?: string;
  results?: number;
  /** The library list only. */
  pagination?: MediaPagination;
  data: {
    media: MediaAsset[];
    /** Uploads only: files the server couldn't add. */
    failed?: Array<{ name: string; reason: string }>;
    uploadedCount?: number;
    failedCount?: number;
  };
}

export interface SingleMediaResponse {
  status: string;
  data: {
    media: MediaAsset;
  };
}

export interface BulkDeleteMediaResponse {
  status: string;
  message: string;
  data: {
    deletedCount: number;
  };
}
