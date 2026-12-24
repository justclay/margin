import { nextLink } from "./link";
import {
  googleDocExportUrl,
  looksLikeLoginPage,
  parseSubmission,
  type CanvasSubmission,
  type ParsedSubmission,
} from "./parse";

export class CanvasSessionError extends Error {
  constructor() {
    super("Sign in to Canvas again, then pull into Margin.");
    this.name = "CanvasSessionError";
  }
}

export type CanvasPullPreview = {
  courseName: string;
  assignmentTitle: string;
  rubricDetected: boolean;
  criterionCount: number;
  submissionCount: number;
};

export type CanvasCourse = {
  id: number | string;
  name: string;
  term?: { name?: string } | null;
};

export type CanvasAssignment = {
  id: number | string;
  name: string;
  description?: string | null;
  points_possible?: number | null;
  grading_type?: string | null;
  post_manually?: boolean | null;
  rubric?: unknown;
  rubric_settings?: { id?: number | string; title?: string } | null;
};

export async function canvasJson<T>(
  url: string,
): Promise<{ data: T; link: string | null }> {
  const response = await fetch(url, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const contentType = response.headers.get("content-type");
  const text = await response.text();
  if (looksLikeLoginPage(response.status, contentType, text, response.url)) {
    throw new CanvasSessionError();
  }
  if (!response.ok) {
    throw new Error(`Canvas returned ${response.status} for ${url}`);
  }
  try {
    return { data: JSON.parse(text) as T, link: nextLink(response.headers.get("Link")) };
  } catch {
    throw new CanvasSessionError();
  }
}

export async function canvasPages<T>(firstUrl: string): Promise<T[]> {
  const items: T[] = [];
  let url: string | null = firstUrl;
  const seen = new Set<string>();
  while (url && seen.size < 40) {
    if (seen.has(url)) break;
    seen.add(url);
    const page: { data: T[]; link: string | null } = await canvasJson<T[]>(url);
    if (!Array.isArray(page.data)) break;
    items.push(...page.data);
    url = page.link;
  }
  return items;
}

export async function loadAssignmentBundle(input: {
  origin: string;
  courseId: string;
  assignmentId: string;
}): Promise<{
  course: CanvasCourse;
  assignment: CanvasAssignment;
  submissions: ParsedSubmission[];
}> {
  const course = await canvasJson<CanvasCourse>(
    `${input.origin}/api/v1/courses/${input.courseId}`,
  );
  const assignment = await canvasJson<CanvasAssignment>(
    `${input.origin}/api/v1/courses/${input.courseId}/assignments/${input.assignmentId}?include[]=rubric`,
  );
  const raw = await canvasPages<CanvasSubmission>(
    `${input.origin}/api/v1/courses/${input.courseId}/assignments/${input.assignmentId}/submissions?include[]=user&include[]=submission_comments&include[]=rubric_assessment&per_page=100`,
  );
  return {
    course: course.data,
    assignment: assignment.data,
    submissions: raw
      .map(parseSubmission)
      .filter((row): row is ParsedSubmission => Boolean(row)),
  };
}

export function previewFromBundle(bundle: {
  course: CanvasCourse;
  assignment: CanvasAssignment;
  submissions: ParsedSubmission[];
}): CanvasPullPreview {
  const rubric = rubricCriteria(bundle.assignment);
  return {
    courseName: bundle.course.name,
    assignmentTitle: bundle.assignment.name,
    rubricDetected: rubric.length > 0,
    criterionCount: rubric.length,
    submissionCount: bundle.submissions.length,
  };
}

export function rubricPayload(assignment: CanvasAssignment) {
  const criteria = rubricCriteria(assignment);
  if (criteria.length === 0) return null;
  const settings = assignment.rubric_settings;
  return {
    id: settings?.id ?? null,
    title: settings?.title ?? assignment.name,
    data: criteria,
  };
}

function rubricCriteria(assignment: CanvasAssignment): unknown[] {
  return Array.isArray(assignment.rubric) ? assignment.rubric : [];
}

export async function hydrateSubmission(
  submission: ParsedSubmission,
): Promise<Record<string, unknown>> {
  const attachments = [];
  for (const file of submission.attachments) {
    if (file.empty || !file.url) {
      attachments.push({
        filename: file.filename,
        mime: file.mime,
        size: file.size ?? 0,
        empty: true,
      });
      continue;
    }
    try {
      const downloaded = await downloadBytes(file.url);
      attachments.push({
        filename: file.filename,
        mime: file.mime || downloaded.mime,
        size: downloaded.bytes.byteLength,
        empty: downloaded.bytes.byteLength === 0,
        bytesBase64: downloaded.bytes.byteLength
          ? bytesToBase64(downloaded.bytes)
          : undefined,
      });
    } catch (error) {
      if (error instanceof CanvasSessionError) throw error;
      attachments.push({
        filename: file.filename,
        mime: file.mime,
        size: file.size ?? undefined,
        empty: false,
      });
    }
  }

  let exportedText: string | null = null;
  if (
    attachments.every((file) => !file.bytesBase64) &&
    !submission.body &&
    submission.googleDocUrl
  ) {
    exportedText = await tryGoogleExport(submission.googleDocUrl);
  }

  return {
    canvasUserId: submission.canvasUserId,
    canvasSubmissionId: submission.canvasSubmissionId,
    studentName: submission.studentName,
    submissionType: submission.submissionType,
    attempt: submission.attempt,
    submittedAt: submission.submittedAt,
    body: submission.body,
    url: submission.url,
    previewUrl: submission.previewUrl,
    workflowState: submission.workflowState,
    missing: submission.missing,
    attachments,
    googleDocUrl: submission.googleDocUrl,
    exportedText,
  };
}

async function downloadBytes(url: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const response = await fetch(url, { credentials: "include" });
  const contentType = response.headers.get("content-type");
  if (looksLikeLoginPage(response.status, contentType, "", response.url)) {
    throw new CanvasSessionError();
  }
  if (!response.ok) throw new Error("download failed");
  const buffer = new Uint8Array(await response.arrayBuffer());
  return { bytes: buffer, mime: contentType ?? "" };
}

async function tryGoogleExport(url: string): Promise<string | null> {
  const exportUrl = googleDocExportUrl(url);
  if (!exportUrl) return null;
  try {
    const response = await fetch(exportUrl, { credentials: "include" });
    if (!response.ok) return null;
    const text = (await response.text()).trim();
    if (!text || text.startsWith("<")) return null;
    return text;
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
