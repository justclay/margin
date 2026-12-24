export type CanvasAttachment = {
  id?: number | string;
  filename?: string;
  display_name?: string;
  "content-type"?: string;
  content_type?: string;
  size?: number;
  url?: string;
};

export type CanvasSubmission = {
  id?: number | string;
  user_id?: number | string;
  attempt?: number | null;
  submitted_at?: string | null;
  workflow_state?: string | null;
  submission_type?: string | null;
  body?: string | null;
  url?: string | null;
  preview_url?: string | null;
  missing?: boolean;
  attachments?: CanvasAttachment[] | null;
  user?: { id?: number | string; name?: string; sortable_name?: string } | null;
};

export type ParsedAttachment = {
  filename: string;
  mime: string;
  url: string | null;
  size: number | null;
  empty: boolean;
};

export type ParsedSubmission = {
  canvasUserId: string;
  canvasSubmissionId: string | null;
  studentName: string;
  submissionType: string | null;
  attempt: number | null;
  submittedAt: string | null;
  body: string | null;
  url: string | null;
  previewUrl: string | null;
  workflowState: string | null;
  missing: boolean;
  attachments: ParsedAttachment[];
  googleDocUrl: string | null;
};

const GOOGLE_DOC =
  /https?:\/\/(?:docs|drive)\.google\.com\/(?:document\/d\/|open\?id=|file\/d\/)[a-zA-Z0-9_-]+/i;

export function parseSubmission(row: CanvasSubmission): ParsedSubmission | null {
  const canvasUserId = row.user_id ?? row.user?.id;
  if (canvasUserId == null) return null;
  const attachments = (row.attachments ?? []).map(parseAttachment);
  const googleDocUrl =
    googleDocIn(row.url) || googleDocIn(row.body) || googleDocIn(row.preview_url);
  const missing =
    Boolean(row.missing) ||
    row.workflow_state === "unsubmitted" ||
    (!row.submitted_at &&
      !row.body &&
      attachments.length === 0 &&
      !row.url &&
      row.workflow_state !== "submitted" &&
      row.workflow_state !== "graded" &&
      row.workflow_state !== "pending_review");
  return {
    canvasUserId: String(canvasUserId),
    canvasSubmissionId: row.id == null ? null : String(row.id),
    studentName: studentName(row),
    submissionType: row.submission_type ?? null,
    attempt: row.attempt ?? null,
    submittedAt: row.submitted_at ?? null,
    body: row.body ?? null,
    url: row.url ?? null,
    previewUrl: row.preview_url ?? null,
    workflowState: row.workflow_state ?? null,
    missing,
    attachments,
    googleDocUrl,
  };
}

export function parseAttachment(file: CanvasAttachment): ParsedAttachment {
  const filename = file.filename || file.display_name || "attachment";
  const size = typeof file.size === "number" ? file.size : null;
  return {
    filename,
    mime: file["content-type"] || file.content_type || "",
    url: file.url ?? null,
    size,
    empty: size === 0,
  };
}

export function studentName(row: CanvasSubmission): string {
  const name = row.user?.name?.trim() || row.user?.sortable_name?.trim();
  if (name) return name;
  return `Student ${row.user_id ?? row.user?.id ?? ""}`.trim();
}

export function googleDocIn(value: string | null | undefined): string | null {
  if (!value) return null;
  return value.match(GOOGLE_DOC)?.[0] ?? null;
}

export function googleDocExportUrl(url: string): string | null {
  const match = url.match(
    /https?:\/\/(?:docs|drive)\.google\.com\/(?:document\/d\/|open\?id=|file\/d\/)([a-zA-Z0-9_-]+)/i,
  );
  if (!match?.[1]) return null;
  return `https://docs.google.com/document/d/${match[1]}/export?format=txt`;
}

export function assignmentIdsFromUrl(href: string): {
  courseId: string;
  assignmentId: string;
} | null {
  try {
    const url = new URL(href);
    const assignment = url.pathname.match(/\/courses\/(\d+)\/assignments\/(\d+)(?:\/|$)/);
    if (assignment?.[1] && assignment[2]) {
      return { courseId: assignment[1], assignmentId: assignment[2] };
    }
    const speed = url.pathname.match(/\/courses\/(\d+)\/gradebook\/speed_grader\/?$/);
    const assignmentId = url.searchParams.get("assignment_id");
    if (speed?.[1] && assignmentId) {
      return { courseId: speed[1], assignmentId };
    }
    return null;
  } catch {
    return null;
  }
}

export function looksLikeLoginPage(
  status: number,
  contentType: string | null,
  body: string,
  finalUrl: string,
): boolean {
  if (status === 401 || status === 403) return true;
  if (/\/login(?:\/|$|\?)/i.test(finalUrl)) return true;
  const type = contentType ?? "";
  if (type.includes("text/html") && /login|sign in|sso/i.test(body.slice(0, 2000))) {
    return true;
  }
  return false;
}
