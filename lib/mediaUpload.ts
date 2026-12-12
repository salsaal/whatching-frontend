import { MediaFileType } from "@/client-api/types/media.type";

// Uploading straight from a media slot (template header, flow block, …).
// The file also lands in the Media library, so it's used exactly as if it
// had been picked there. Checked here first so people get a plain answer
// before waiting on an upload the server would refuse.

// WhatsApp's limits (backend mediaUploadRejection, 11 Dec 2026): images
// JPG/PNG up to 5 MB; video MP4/3GP, audio MP3/M4A/AAC/AMR/OGG and
// documents up to 16 MB.
const MB = 1024 * 1024;
export const MEDIA_UPLOAD_MAX_BYTES: Record<MediaFileType, number> = {
  image: 5 * MB,
  video: 16 * MB,
  audio: 16 * MB,
  document: 16 * MB
};

/** One line for the Media page: what can be added. */
export const MEDIA_LIMITS_TEXT =
  "Images: JPG or PNG up to 5 MB. Videos: MP4 or 3GP up to 16 MB. Audio: MP3, M4A, AAC, AMR or OGG up to 16 MB. Documents up to 16 MB.";

const IMAGE_TYPES = ["image/jpeg", "image/png"];
const VIDEO_TYPES = ["video/mp4", "video/3gpp"];
const AUDIO_TYPES = [
  "audio/aac",
  "audio/amr",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
  "audio/opus"
];
const AUDIO_EXTENSIONS = [".mp3", ".m4a", ".aac", ".amr", ".ogg", ".opus"];
/**
 * Documents WhatsApp sends (its media reference): text, PDF, Word, Excel
 * and PowerPoint. Template document headers take only these; the library
 * also keeps CSV files.
 */
export const WHATSAPP_DOCUMENT_EXTENSIONS = [
  ".txt",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx"
];

const DOCUMENT_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".csv",
  ".txt"
];

const extension = (name: string) => {
  const match = name.toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : "";
};

/** The file chooser's filter for a slot. */
export const uploadAccept = (kind: MediaFileType, whatsappDocsOnly = false) => {
  if (kind === "image") return ".jpg,.jpeg,.png,image/jpeg,image/png";
  if (kind === "video") return ".mp4,.3gp,video/mp4,video/3gpp";
  if (kind === "audio") return [...AUDIO_EXTENSIONS, ...AUDIO_TYPES].join(",");
  return (
    whatsappDocsOnly ? WHATSAPP_DOCUMENT_EXTENSIONS : DOCUMENT_EXTENSIONS
  ).join(",");
};

/** Why this file can't go in this slot, or "" when it can. */
export const uploadProblem = (
  file: Pick<File, "name" | "type" | "size">,
  kind: MediaFileType,
  whatsappDocsOnly = false
) => {
  const ext = extension(file.name);
  const isWebpOrSvg =
    file.type === "image/webp" ||
    file.type === "image/svg+xml" ||
    ext === ".webp" ||
    ext === ".svg";
  if (isWebpOrSvg) return "Use a JPG or PNG image.";
  if (kind === "image") {
    const ok =
      IMAGE_TYPES.includes(file.type) ||
      [".jpg", ".jpeg", ".png"].includes(ext);
    if (!ok) return "Use a JPG or PNG image.";
  }
  if (kind === "video") {
    const ok =
      VIDEO_TYPES.includes(file.type) || [".mp4", ".3gp"].includes(ext);
    if (!ok) return "Use an MP4 or 3GP video.";
  }
  if (kind === "audio") {
    const ok =
      AUDIO_TYPES.includes(file.type) || AUDIO_EXTENSIONS.includes(ext);
    if (!ok) return "Use an MP3, M4A, AAC, AMR or OGG audio file.";
  }
  if (kind === "document") {
    if (whatsappDocsOnly && !WHATSAPP_DOCUMENT_EXTENSIONS.includes(ext)) {
      return "Use a PDF, Word, Excel, PowerPoint or text file.";
    }
    if (!whatsappDocsOnly && !DOCUMENT_EXTENSIONS.includes(ext)) {
      return "Use a PDF, Word, Excel, PowerPoint, CSV or text file.";
    }
  }
  const max = MEDIA_UPLOAD_MAX_BYTES[kind];
  if (file.size > max) {
    const what =
      kind === "image"
        ? "Images"
        : kind === "video"
          ? "Videos"
          : kind === "audio"
            ? "Audio files"
            : "Files";
    return `This file is over ${max / MB} MB. ${what} can be up to ${max / MB} MB.`;
  }
  return "";
};

/** Template header formats and flow block types, as a media kind. */
export const mediaKindOf = (type?: string | null): MediaFileType | null => {
  const value = (type || "").toLowerCase();
  if (
    value === "image" ||
    value === "video" ||
    value === "audio" ||
    value === "document"
  ) {
    return value;
  }
  return null;
};

/** What a picked file is, by its type or name: the kind it's checked as. */
export const mediaKindOfFile = (
  file: Pick<File, "name" | "type">
): MediaFileType => {
  const name = file.name.toLowerCase();
  if (
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|svg|gif|heic|bmp)$/.test(name)
  ) {
    return "image";
  }
  if (
    file.type.startsWith("video/") ||
    /\.(mp4|3gp|mov|avi|mkv|webm|m4v)$/.test(name)
  ) {
    return "video";
  }
  if (
    file.type.startsWith("audio/") ||
    /\.(mp3|m4a|aac|amr|ogg|opus|wav|flac)$/.test(name)
  ) {
    return "audio";
  }
  return "document";
};
