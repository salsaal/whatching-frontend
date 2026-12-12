import { describe, expect, it } from "vitest";

import {
  MEDIA_UPLOAD_MAX_BYTES,
  mediaKindOf,
  mediaKindOfFile,
  uploadAccept,
  uploadProblem
} from "./mediaUpload";

const file = (name: string, type: string, size = 1000) => ({
  name,
  type,
  size
});

describe("uploading from a media slot", () => {
  it("refuses WebP and SVG with one plain answer", () => {
    expect(uploadProblem(file("a.webp", "image/webp"), "image")).toBe(
      "Use a JPG or PNG image."
    );
    expect(uploadProblem(file("logo.svg", "image/svg+xml"), "image")).toBe(
      "Use a JPG or PNG image."
    );
    expect(uploadProblem(file("a.webp", "image/webp"), "document")).toBe(
      "Use a JPG or PNG image."
    );
  });

  it("takes only what the slot needs", () => {
    expect(uploadProblem(file("a.png", "image/png"), "image")).toBe("");
    expect(uploadProblem(file("a.JPG", ""), "image")).toBe("");
    expect(uploadProblem(file("a.mp4", "video/mp4"), "image")).toBe(
      "Use a JPG or PNG image."
    );
    expect(uploadProblem(file("a.mp4", "video/mp4"), "video")).toBe("");
    expect(uploadProblem(file("a.mov", "video/quicktime"), "video")).toBe(
      "Use an MP4 or 3GP video."
    );
    expect(uploadProblem(file("menu.pdf", "application/pdf"), "document")).toBe(
      ""
    );
    expect(uploadProblem(file("list.xlsx", ""), "document")).toBe("");
    // Template document headers: what WhatsApp sends, not CSV.
    expect(uploadProblem(file("list.xlsx", ""), "document", true)).toBe("");
    expect(uploadProblem(file("deck.pptx", ""), "document", true)).toBe("");
    expect(uploadProblem(file("list.csv", "text/csv"), "document", true)).toBe(
      "Use a PDF, Word, Excel, PowerPoint or text file."
    );
    expect(uploadProblem(file("a.png", "image/png"), "document")).toBe(
      "Use a PDF, Word, Excel, PowerPoint, CSV or text file."
    );
  });

  it("follows WhatsApp's size limits per type", () => {
    const MB = 1024 * 1024;
    expect(MEDIA_UPLOAD_MAX_BYTES.image).toBe(5 * MB);
    expect(
      uploadProblem(file("big.png", "image/png", 5 * MB + 1), "image")
    ).toBe("This file is over 5 MB. Images can be up to 5 MB.");
    expect(uploadProblem(file("ok.png", "image/png", 5 * MB), "image")).toBe(
      ""
    );
    expect(uploadProblem(file("clip.mp4", "video/mp4", 16 * MB), "video")).toBe(
      ""
    );
    expect(
      uploadProblem(file("clip.mp4", "video/mp4", 16 * MB + 1), "video")
    ).toBe("This file is over 16 MB. Videos can be up to 16 MB.");
    expect(
      uploadProblem(
        file("menu.pdf", "application/pdf", 16 * MB + 1),
        "document"
      )
    ).toBe("This file is over 16 MB. Files can be up to 16 MB.");
  });

  it("takes audio as its own type", () => {
    expect(uploadProblem(file("hi.mp3", "audio/mpeg"), "audio")).toBe("");
    expect(uploadProblem(file("note.m4a", ""), "audio")).toBe("");
    expect(uploadProblem(file("note.ogg", "audio/ogg"), "audio")).toBe("");
    expect(uploadProblem(file("song.wav", "audio/wav"), "audio")).toBe(
      "Use an MP3, M4A, AAC, AMR or OGG audio file."
    );
    expect(
      uploadProblem(
        file("long.mp3", "audio/mpeg", 16 * 1024 * 1024 + 1),
        "audio"
      )
    ).toBe("This file is over 16 MB. Audio files can be up to 16 MB.");
    expect(mediaKindOfFile(file("hi.mp3", "audio/mpeg"))).toBe("audio");
    expect(mediaKindOfFile(file("note.amr", ""))).toBe("audio");
    expect(mediaKindOfFile(file("a.png", "image/png"))).toBe("image");
    expect(mediaKindOfFile(file("menu.pdf", "application/pdf"))).toBe(
      "document"
    );
  });

  it("filters the file chooser to the slot", () => {
    expect(uploadAccept("image")).toContain(".png");
    expect(uploadAccept("image")).not.toContain("webp");
    expect(uploadAccept("document", true)).toContain(".docx");
    expect(uploadAccept("document", true)).not.toContain(".csv");
    expect(uploadAccept("document")).toContain(".docx");
  });

  it("reads header formats and block types as a kind", () => {
    expect(mediaKindOf("IMAGE")).toBe("image");
    expect(mediaKindOf("document")).toBe("document");
    expect(mediaKindOf("TEXT")).toBeNull();
    expect(mediaKindOf(undefined)).toBeNull();
  });
});
