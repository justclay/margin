import { canvasText, googleDocUrl } from "@/lib/canvas/html";
import type { PullFlag } from "@/lib/canvas/flags";
import { extractHandIn } from "@/lib/handin/extract";
import { classifyUpload } from "@/lib/rubric/filetype";
import { saveUpload } from "@/lib/storage";
import { buildEssayKey } from "@/lib/storage/key";
import { HAND_IN_MAX_BYTES } from "@/lib/stack/intake";
import type { PullAttachment, PullSubmission } from "@/lib/extension/schema";

export type PreparedHandIn = {
  essayText: string | null;
  intake: string;
  sourceType: string;
  status: string;
  fairCopyState: string;
  fileKey: string | null;
  fileName: string | null;
  fileMime: string | null;
  intakeNote: string | null;
  pullFlag: PullFlag | null;
  pullFlagDetail: string | null;
};

export async function prepareCanvasHandIn(
  submission: PullSubmission,
): Promise<PreparedHandIn> {
  const exported = submission.exportedText?.trim() ?? "";
  if (exported) {
    return textHandIn(exported, "canvas_google_doc");
  }

  const body = canvasText(submission.body);
  const attachments = submission.attachments ?? [];
  const usable = attachments.filter((file) => !file.empty && file.bytesBase64);

  if (body && usable.length === 0) {
    return textHandIn(body, "canvas_text");
  }

  if (usable.length > 0) {
    const file = usable[0] as PullAttachment;
    return fileHandIn(file);
  }

  const emptyFile = attachments.find(
    (file) => file.empty || file.size === 0 || file.bytesBase64 === "",
  );
  if (emptyFile) {
    return flagged({
      intake: "canvas_file",
      sourceType: "canvas_file",
      pullFlag: "empty_attachment",
      pullFlagDetail: `${emptyFile.filename} arrived empty, so there is no essay to read.`,
    });
  }

  const link =
    googleDocUrl(submission.googleDocUrl) ||
    googleDocUrl(submission.url) ||
    googleDocUrl(submission.body) ||
    googleDocUrl(submission.previewUrl);
  if (link) {
    return flagged({
      intake: "canvas_google_doc",
      sourceType: "canvas_google_doc",
      pullFlag: "google_doc_link_only",
      pullFlagDetail: `This turn-in is a Google Doc link, and Margin could not export the document. ${link}`,
    });
  }

  const missing =
    submission.missing ||
    submission.workflowState === "unsubmitted" ||
    submission.workflow_state === "unsubmitted" ||
    (!body && attachments.length === 0 && !submission.url);
  if (missing) {
    return flagged({
      intake: "canvas",
      sourceType: "canvas",
      pullFlag: "missing_essay",
      pullFlagDetail: "Canvas has no essay for this student yet.",
    });
  }

  if (attachments.length > 0 && usable.length === 0) {
    return flagged({
      intake: "canvas_file",
      sourceType: "canvas_file",
      pullFlag: "unreadable_file",
      pullFlagDetail:
        "The attachment was listed, but Margin did not receive the file bytes.",
    });
  }

  return flagged({
    intake: "canvas",
    sourceType: "canvas",
    pullFlag: "missing_essay",
    pullFlagDetail: "Canvas has no essay text or readable file for this student.",
  });
}

async function fileHandIn(file: PullAttachment): Promise<PreparedHandIn> {
  let data: Buffer;
  try {
    data = Buffer.from(file.bytesBase64 ?? "", "base64");
  } catch {
    return flagged({
      intake: "canvas_file",
      sourceType: "canvas_file",
      pullFlag: "unreadable_file",
      pullFlagDetail: `${file.filename} could not be decoded.`,
    });
  }
  if (data.length === 0) {
    return flagged({
      intake: "canvas_file",
      sourceType: "canvas_file",
      fileName: file.filename,
      fileMime: file.mime || null,
      pullFlag: "empty_attachment",
      pullFlagDetail: `${file.filename} arrived empty, so there is no essay to read.`,
    });
  }
  if (data.length > HAND_IN_MAX_BYTES) {
    return flagged({
      intake: "canvas_file",
      sourceType: "canvas_file",
      fileName: file.filename,
      fileMime: file.mime || null,
      pullFlag: "unreadable_file",
      pullFlagDetail: `${file.filename} is over 20 MB.`,
    });
  }

  const mime = file.mime || "application/octet-stream";
  const read = await extractHandIn({ filename: file.filename, mime, data });
  const key = buildEssayKey(file.filename);
  await saveUpload(key, data, mime);
  const kind = classifyUpload(file.filename, mime);
  const intake =
    kind === "docx"
      ? "docx"
      : kind === "text"
        ? "txt"
        : kind === "pdf"
          ? "pdf"
          : kind === "image"
            ? "image"
            : "file";

  if (read.kind === "text") {
    return {
      essayText: read.text,
      intake,
      sourceType: intake,
      status: "ready",
      fairCopyState: "not_needed",
      fileKey: key,
      fileName: file.filename,
      fileMime: mime,
      intakeNote: null,
      pullFlag: null,
      pullFlagDetail: null,
    };
  }
  if (read.kind === "needs_fair_copy") {
    return {
      essayText: null,
      intake,
      sourceType: intake,
      status: "needs_fair_copy",
      fairCopyState: "needed",
      fileKey: key,
      fileName: file.filename,
      fileMime: mime,
      intakeNote: read.note,
      pullFlag: null,
      pullFlagDetail: null,
    };
  }
  return {
    essayText: null,
    intake,
    sourceType: intake,
    status: "unreadable",
    fairCopyState: "not_needed",
    fileKey: key,
    fileName: file.filename,
    fileMime: mime,
    intakeNote: read.note,
    pullFlag: "unreadable_file",
    pullFlagDetail: read.note,
  };
}

function textHandIn(text: string, intake: string): PreparedHandIn {
  return {
    essayText: text,
    intake,
    sourceType: intake,
    status: "ready",
    fairCopyState: "not_needed",
    fileKey: null,
    fileName: null,
    fileMime: null,
    intakeNote: null,
    pullFlag: null,
    pullFlagDetail: null,
  };
}

function flagged(
  input: Partial<PreparedHandIn> & {
    intake: string;
    sourceType: string;
    pullFlag: PullFlag;
    pullFlagDetail: string;
  },
): PreparedHandIn {
  return {
    essayText: null,
    intake: input.intake,
    sourceType: input.sourceType,
    status: "unreadable",
    fairCopyState: "not_needed",
    fileKey: input.fileKey ?? null,
    fileName: input.fileName ?? null,
    fileMime: input.fileMime ?? null,
    intakeNote: input.pullFlagDetail,
    pullFlag: input.pullFlag,
    pullFlagDetail: input.pullFlagDetail,
  };
}
