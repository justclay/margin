import {
  CanvasSessionError,
  hydrateSubmission,
  loadAssignmentBundle,
  previewFromBundle,
  rubricPayload,
} from "./canvas";
import { assignmentIdsFromUrl } from "./parse";
import {
  CanvasSessionError as ReturnSessionError,
  returnSignedOffWork,
  type ReturnSubmission,
} from "./return";

const ROOT_ID = "margin-pull-root";

void boot();

async function boot() {
  const ids = assignmentIdsFromUrl(location.href);
  if (!ids) return;
  if (document.getElementById(ROOT_ID)) return;
  mountButton(ids);
}

function mountButton(ids: { courseId: string; assignmentId: string }) {
  const root = document.createElement("div");
  root.id = ROOT_ID;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "margin-pull-button";
  button.textContent = "Pull into Margin";
  button.addEventListener("click", () => {
    void openDrawer(ids);
  });
  root.append(button);
  document.body.append(root);
}

async function openDrawer(ids: { courseId: string; assignmentId: string }) {
  const drawer = ensureDrawer();
  drawer.hidden = false;
  setDrawer(drawer, { status: "Reading this assignment from Canvas…" });
  try {
    const bundle = await loadAssignmentBundle({
      origin: location.origin,
      courseId: ids.courseId,
      assignmentId: ids.assignmentId,
    });
    const preview = previewFromBundle(bundle);
    const state = (await chrome.runtime.sendMessage({ type: "state" })) as {
      state?: { token?: string | null };
    };
    const queue = state.state?.token
      ? ((await chrome.runtime.sendMessage({
          type: "returnQueue",
          payload: {
            canvasDomain: location.host,
            courseId: ids.courseId,
            assignmentId: ids.assignmentId,
          },
        })) as QueueResult)
      : null;
    setDrawer(drawer, {
      preview,
      paired: Boolean(state.state?.token),
      actionLabel: "Pull into Margin",
      queue,
      onPull: () => {
        void runPull(drawer, ids, bundle);
      },
      onReturn: () => {
        void runReturn(drawer, ids, preview, false);
      },
      onRetry: () => {
        void runReturn(drawer, ids, preview, true);
      },
    });
    const me = (await chrome.runtime.sendMessage({ type: "me" })) as { ok?: boolean };
    if (!me.ok) {
      setDrawer(drawer, {
        preview,
        paired: false,
        error: "Pair this browser with Margin from the extension popup first.",
      });
    }
  } catch (error) {
    setDrawer(drawer, {
      error:
        error instanceof CanvasSessionError
          ? error.message
          : "Margin could not read this Canvas assignment.",
    });
  }
}

async function runPull(
  drawer: HTMLElement,
  ids: { courseId: string; assignmentId: string },
  bundle: Awaited<ReturnType<typeof loadAssignmentBundle>>,
) {
  setDrawer(drawer, {
    preview: previewFromBundle(bundle),
    paired: true,
    status: "Collecting essays…",
  });
  try {
    const submissions = [];
    for (let index = 0; index < bundle.submissions.length; index += 1) {
      const submission = bundle.submissions[index];
      if (!submission) continue;
      setDrawer(drawer, {
        preview: previewFromBundle(bundle),
        paired: true,
        status: `Collecting essay ${index + 1} of ${bundle.submissions.length}…`,
      });
      submissions.push(await hydrateSubmission(submission));
    }
    setDrawer(drawer, {
      preview: previewFromBundle(bundle),
      paired: true,
      status: "Sending the stack to Margin…",
    });
    const term =
      bundle.course.term && typeof bundle.course.term === "object"
        ? (bundle.course.term.name ?? null)
        : null;
    const result = (await chrome.runtime.sendMessage({
      type: "pull",
      payload: {
        canvasDomain: location.host,
        course: {
          id: bundle.course.id,
          name: bundle.course.name,
          term,
        },
        assignment: {
          id: bundle.assignment.id,
          title: bundle.assignment.name,
          description: bundle.assignment.description ?? null,
          points_possible: bundle.assignment.points_possible ?? null,
          grading_type: bundle.assignment.grading_type ?? null,
          post_manually: bundle.assignment.post_manually ?? null,
        },
        rubric: rubricPayload(bundle.assignment),
        submissions,
      },
    })) as {
      ok?: boolean;
      error?: string;
      stackUrl?: string;
      catchUp?: boolean;
      counts?: {
        imported: number;
        updated: number;
        skippedSignedOff: number;
        flagged: number;
        total: number;
      };
    };
    if (!result.ok) {
      setDrawer(drawer, {
        preview: previewFromBundle(bundle),
        error: result.error || "Margin could not take this pull.",
      });
      return;
    }
    setDrawer(drawer, {
      preview: previewFromBundle(bundle),
      summary: result,
    });
    const button = document.querySelector(".margin-pull-button");
    if (button) button.textContent = result.catchUp ? "Catch up" : "Pull into Margin";
  } catch (error) {
    setDrawer(drawer, {
      error:
        error instanceof CanvasSessionError
          ? error.message
          : "The pull stopped before Margin received the essays.",
    });
  }
}

async function runReturn(
  drawer: HTMLElement,
  ids: { courseId: string; assignmentId: string },
  preview: ReturnType<typeof previewFromBundle>,
  retryFailed: boolean,
) {
  setDrawer(drawer, {
    preview,
    paired: true,
    status: retryFailed ? "Loading failed returns…" : "Loading signed-off essays…",
  });
  const queue = (await chrome.runtime.sendMessage({
    type: "returnQueue",
    payload: {
      canvasDomain: location.host,
      courseId: ids.courseId,
      assignmentId: ids.assignmentId,
      retryFailed,
    },
  })) as QueueResult;
  if (!queue.ok || !queue.stackId) {
    setDrawer(drawer, {
      preview,
      error: queue.error || "Margin has no signed-off essays ready to return.",
    });
    return;
  }
  const rows = (queue.submissions ?? []) as ReturnSubmission[];
  if (rows.length === 0) {
    setDrawer(drawer, {
      preview,
      queue,
      error: retryFailed
        ? "No failed returns are waiting."
        : "No signed-off essays are ready to return.",
    });
    return;
  }
  try {
    const results = await returnSignedOffWork({
      origin: location.origin,
      courseId: ids.courseId,
      assignmentId: ids.assignmentId,
      submissions: rows,
      deps: {
        fetch: fetch.bind(globalThis),
        cookieHeader: () => document.cookie,
        loadPdf: async (row) => {
          const pdf = (await chrome.runtime.sendMessage({
            type: "feedbackPdf",
            payload: { stackId: queue.stackId, submissionId: row.submissionId },
          })) as { ok?: boolean; bytesBase64?: string };
          if (!pdf.ok || !pdf.bytesBase64) return null;
          return base64ToBytes(pdf.bytesBase64);
        },
        onProgress: (index, total) => {
          setDrawer(drawer, {
            preview,
            paired: true,
            status: `Returning ${index} of ${total}…`,
          });
        },
        onStart: async (row) => {
          await chrome.runtime.sendMessage({
            type: "returnStatus",
            payload: {
              stackId: queue.stackId,
              submissionId: row.submissionId,
              status: "returning",
            },
          });
        },
        onResult: async (result) => {
          await chrome.runtime.sendMessage({
            type: "returnStatus",
            payload: {
              stackId: queue.stackId,
              submissionId: result.submissionId,
              status: result.status,
              error: result.error ?? null,
              httpStatus: result.httpStatus ?? null,
              postedGrade: result.postedGrade ?? null,
              withPdf: result.withPdf ?? false,
            },
          });
        },
      },
    });
    const failed = results.filter((row) => row.status === "error").length;
    const returned = results.filter((row) => row.status === "returned").length;
    setDrawer(drawer, {
      preview,
      paired: true,
      returnSummary: { returned, failed, total: results.length },
      queue: {
        ...queue,
        failedCount: failed,
        readyCount: failed,
      },
      onRetry:
        failed > 0
          ? () => {
              void runReturn(drawer, ids, preview, true);
            }
          : undefined,
    });
  } catch (error) {
    setDrawer(drawer, {
      preview,
      error:
        error instanceof ReturnSessionError || error instanceof CanvasSessionError
          ? error.message
          : "The return stopped before every signed-off essay went back.",
    });
  }
}

type QueueResult = {
  ok?: boolean;
  error?: string;
  stackId?: string;
  readyCount?: number;
  failedCount?: number;
  returnedCount?: number;
  unsignedLeftOut?: number;
  submissions?: ReturnSubmission[];
};

function ensureDrawer(): HTMLElement {
  let drawer = document.getElementById("margin-pull-drawer");
  if (drawer) return drawer;
  drawer = document.createElement("aside");
  drawer.id = "margin-pull-drawer";
  drawer.hidden = true;
  document.body.append(drawer);
  return drawer;
}

function setDrawer(
  drawer: HTMLElement,
  view: {
    preview?: {
      courseName: string;
      assignmentTitle: string;
      rubricDetected: boolean;
      criterionCount: number;
      submissionCount: number;
    };
    paired?: boolean;
    actionLabel?: string;
    status?: string;
    error?: string;
    summary?: {
      stackUrl?: string;
      catchUp?: boolean;
      counts?: {
        imported: number;
        updated: number;
        skippedSignedOff: number;
        flagged: number;
        total: number;
      };
    };
    queue?: QueueResult | null;
    returnSummary?: { returned: number; failed: number; total: number };
    onPull?: () => void;
    onReturn?: () => void;
    onRetry?: () => void;
  },
) {
  drawer.replaceChildren();
  const close = document.createElement("button");
  close.type = "button";
  close.className = "margin-drawer-close";
  close.textContent = "Close";
  close.addEventListener("click", () => {
    drawer.hidden = true;
  });
  const title = document.createElement("h2");
  title.textContent = "Margin";
  drawer.append(close, title);

  if (view.preview) {
    drawer.append(
      line("Course", view.preview.courseName),
      line("Assignment", view.preview.assignmentTitle),
      line(
        "Rubric",
        view.preview.rubricDetected
          ? `Yes · ${view.preview.criterionCount} ${
              view.preview.criterionCount === 1 ? "criterion" : "criteria"
            }`
          : "No Canvas rubric",
      ),
      line("Submissions", String(view.preview.submissionCount)),
    );
  }
  if (view.queue?.ok) {
    drawer.append(
      line("Ready to return", String(view.queue.readyCount ?? 0)),
      line("Returned", String(view.queue.returnedCount ?? 0)),
      line("Failed", String(view.queue.failedCount ?? 0)),
    );
  }
  if (view.status) {
    const status = document.createElement("p");
    status.className = "margin-drawer-status";
    status.textContent = view.status;
    drawer.append(status);
  }
  if (view.error) {
    const error = document.createElement("p");
    error.className = "margin-drawer-error";
    error.textContent = view.error;
    drawer.append(error);
  }
  if (view.summary?.counts) {
    const counts = view.summary.counts;
    drawer.append(
      line("Imported", String(counts.imported)),
      line("Updated", String(counts.updated)),
      line("Left signed off", String(counts.skippedSignedOff)),
      line("Flagged", String(counts.flagged)),
    );
    if (view.summary.stackUrl) {
      const link = document.createElement("a");
      link.href = view.summary.stackUrl;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.className = "margin-drawer-open";
      link.textContent = "Open Stack in Margin";
      drawer.append(link);
    }
  } else if (view.returnSummary) {
    drawer.append(
      line("Returned now", String(view.returnSummary.returned)),
      line("Failed now", String(view.returnSummary.failed)),
    );
  } else if (view.paired !== false) {
    if (view.onPull) {
      const pull = document.createElement("button");
      pull.type = "button";
      pull.className = "margin-drawer-pull";
      pull.textContent = view.actionLabel || "Pull into Margin";
      pull.addEventListener("click", view.onPull);
      drawer.append(pull);
    }
    if (view.onReturn && (view.queue?.readyCount ?? 0) > 0) {
      const send = document.createElement("button");
      send.type = "button";
      send.className = "margin-drawer-pull";
      send.textContent = "Return to Canvas";
      send.addEventListener("click", view.onReturn);
      drawer.append(send);
    }
  }
  if (view.onRetry && (view.queue?.failedCount ?? 0) > 0) {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "margin-drawer-pull";
    retry.textContent = "Retry failed";
    retry.addEventListener("click", view.onRetry);
    drawer.append(retry);
  }
}

function line(label: string, value: string): HTMLElement {
  const row = document.createElement("p");
  row.className = "margin-drawer-line";
  const strong = document.createElement("strong");
  strong.textContent = `${label}: `;
  row.append(strong, document.createTextNode(value));
  return row;
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
