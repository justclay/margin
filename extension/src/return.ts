import { looksLikeLoginPage } from "./parse";
import { canvasWriteHeaders, hasCustomMarginHeader, readCsrfToken } from "./csrf";
import { returnDelayMs, wait } from "./pace";

export class CanvasSessionError extends Error {
  constructor() {
    super("Sign in to Canvas again, then return these marks.");
    this.name = "CanvasSessionError";
  }
}

export type ReturnSubmission = {
  submissionId: string;
  canvasUserId: string;
  studentName: string;
  postedGrade: number;
  commentText: string;
  rubricAssessment: Record<string, { points: number; comments: string }>;
  includePdf: boolean;
  pdfFilename: string;
};

export type ReturnResult = {
  submissionId: string;
  status: "returned" | "error";
  error?: string;
  httpStatus?: number;
  postedGrade?: number;
  withPdf?: boolean;
};

export type ReturnDeps = {
  fetch: typeof fetch;
  cookieHeader: () => string;
  delayMs?: () => number;
  sleep?: (ms: number) => Promise<void>;
  loadPdf?: (row: ReturnSubmission) => Promise<Uint8Array | null>;
  onProgress?: (index: number, total: number, name: string) => void;
  onStart?: (row: ReturnSubmission) => Promise<void> | void;
  onResult?: (result: ReturnResult) => Promise<void> | void;
};

export function gradeFormBody(
  row: ReturnSubmission,
  fileIds: string[] = [],
): URLSearchParams {
  const body = new URLSearchParams();
  body.set("submission[posted_grade]", String(row.postedGrade));
  if (row.commentText.trim()) {
    body.set("comment[text_comment]", row.commentText.trim());
  }
  for (const [criterionId, assessment] of Object.entries(row.rubricAssessment)) {
    body.set(`rubric_assessment[${criterionId}][points]`, String(assessment.points));
    if (assessment.comments.trim()) {
      body.set(`rubric_assessment[${criterionId}][comments]`, assessment.comments.trim());
    }
  }
  for (const fileId of fileIds) {
    body.append("comment[file_ids][]", fileId);
  }
  return body;
}

export async function returnSignedOffWork(input: {
  origin: string;
  courseId: string;
  assignmentId: string;
  submissions: ReturnSubmission[];
  deps: ReturnDeps;
}): Promise<ReturnResult[]> {
  const results: ReturnResult[] = [];
  const delayMs = input.deps.delayMs ?? (() => returnDelayMs());
  const sleep = input.deps.sleep ?? wait;
  for (let index = 0; index < input.submissions.length; index += 1) {
    const row = input.submissions[index];
    if (!row) continue;
    input.deps.onProgress?.(index + 1, input.submissions.length, row.studentName);
    await input.deps.onStart?.(row);
    const result = await returnOneStudent({
      origin: input.origin,
      courseId: input.courseId,
      assignmentId: input.assignmentId,
      row,
      deps: input.deps,
    });
    results.push(result);
    await input.deps.onResult?.(result);
    if (index < input.submissions.length - 1) {
      await sleep(delayMs());
    }
  }
  return results;
}

async function returnOneStudent(input: {
  origin: string;
  courseId: string;
  assignmentId: string;
  row: ReturnSubmission;
  deps: ReturnDeps;
}): Promise<ReturnResult> {
  const fileIds: string[] = [];
  let pdfNote = "";
  if (input.row.includePdf && input.deps.loadPdf) {
    try {
      const bytes = await input.deps.loadPdf(input.row);
      if (bytes && bytes.byteLength > 0) {
        const uploaded = await uploadCommentFile({
          origin: input.origin,
          courseId: input.courseId,
          assignmentId: input.assignmentId,
          userId: input.row.canvasUserId,
          filename: input.row.pdfFilename,
          bytes,
          deps: input.deps,
        });
        if (uploaded.ok) fileIds.push(uploaded.fileId);
        else pdfNote = uploaded.error;
      } else {
        pdfNote = "The feedback PDF could not be made, so the grade went without it.";
      }
    } catch (error) {
      if (error instanceof CanvasSessionError) throw error;
      pdfNote = "The feedback PDF did not upload. The grade and comment still went.";
    }
  }

  const csrf = readCsrfToken(input.deps.cookieHeader());
  const headers = {
    ...canvasWriteHeaders(csrf),
    "Content-Type": "application/x-www-form-urlencoded",
  };
  if (hasCustomMarginHeader(headers)) {
    return {
      submissionId: input.row.submissionId,
      status: "error",
      error: "A custom header was blocked before the Canvas write.",
    };
  }
  const url = `${input.origin}/api/v1/courses/${input.courseId}/assignments/${input.assignmentId}/submissions/${input.row.canvasUserId}`;
  const response = await input.deps.fetch(url, {
    method: "PUT",
    credentials: "include",
    headers,
    body: gradeFormBody(input.row, fileIds),
  });
  const text = await response.text();
  if (
    looksLikeLoginPage(
      response.status,
      response.headers.get("content-type"),
      text,
      response.url,
    )
  ) {
    throw new CanvasSessionError();
  }
  if (!response.ok) {
    return {
      submissionId: input.row.submissionId,
      status: "error",
      httpStatus: response.status,
      error: canvasErrorMessage(response.status, text),
    };
  }
  return {
    submissionId: input.row.submissionId,
    status: "returned",
    postedGrade: input.row.postedGrade,
    withPdf: fileIds.length > 0,
    error: pdfNote || undefined,
  };
}

async function uploadCommentFile(input: {
  origin: string;
  courseId: string;
  assignmentId: string;
  userId: string;
  filename: string;
  bytes: Uint8Array;
  deps: ReturnDeps;
}): Promise<{ ok: true; fileId: string } | { ok: false; error: string }> {
  const csrf = readCsrfToken(input.deps.cookieHeader());
  const headers = {
    ...canvasWriteHeaders(csrf),
    "Content-Type": "application/json",
  };
  const start = await input.deps.fetch(
    `${input.origin}/api/v1/courses/${input.courseId}/assignments/${input.assignmentId}/submissions/${input.userId}/comments/files`,
    {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({
        name: input.filename,
        size: input.bytes.byteLength,
        content_type: "application/pdf",
        on_duplicate: "rename",
      }),
    },
  );
  const startText = await start.text();
  if (
    looksLikeLoginPage(
      start.status,
      start.headers.get("content-type"),
      startText,
      start.url,
    )
  ) {
    throw new CanvasSessionError();
  }
  if (!start.ok) {
    return {
      ok: false,
      error: `The feedback PDF upload started with ${start.status}. The grade and comment still went.`,
    };
  }
  let ticket: {
    upload_url?: string;
    upload_params?: Record<string, string>;
    file_param?: string;
  };
  try {
    ticket = JSON.parse(startText) as typeof ticket;
  } catch {
    return { ok: false, error: "Canvas did not return a file upload target." };
  }
  if (!ticket.upload_url) {
    return { ok: false, error: "Canvas did not return a file upload target." };
  }
  const form = new FormData();
  for (const [key, value] of Object.entries(ticket.upload_params ?? {})) {
    form.append(key, value);
  }
  const fileParam = ticket.file_param || "file";
  const pdfBytes = Uint8Array.from(input.bytes);
  form.append(
    fileParam,
    new Blob([pdfBytes], { type: "application/pdf" }),
    input.filename,
  );
  const uploaded = await input.deps.fetch(ticket.upload_url, {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const uploadedText = await uploaded.text();
  if (!uploaded.ok) {
    return {
      ok: false,
      error: `The feedback PDF upload failed with ${uploaded.status}. The grade and comment still went.`,
    };
  }
  try {
    const body = JSON.parse(uploadedText) as { id?: number | string };
    if (body.id == null) {
      return { ok: false, error: "Canvas stored the PDF without a file id." };
    }
    return { ok: true, fileId: String(body.id) };
  } catch {
    return { ok: false, error: "Canvas stored the PDF in a form Margin could not read." };
  }
}

function canvasErrorMessage(status: number, text: string): string {
  if (status === 401 || status === 403) {
    return `${status}: Sign in to Canvas again, then retry this student.`;
  }
  const snippet = text.replace(/\s+/g, " ").trim().slice(0, 180);
  return snippet
    ? `${status}: ${snippet}`
    : `${status}: Canvas did not take this return.`;
}
