import {
  CanvasSessionError,
  hydrateSubmission,
  loadAssignmentBundle,
  previewFromBundle,
  rubricPayload,
} from "./canvas";
import { assignmentIdsFromUrl } from "./parse";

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
    setDrawer(drawer, {
      preview,
      paired: Boolean(state.state?.token),
      actionLabel: "Pull into Margin",
      onPull: () => {
        void runPull(drawer, ids, bundle);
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
    onPull?: () => void;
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
  } else if (view.onPull && view.paired !== false) {
    const pull = document.createElement("button");
    pull.type = "button";
    pull.className = "margin-drawer-pull";
    pull.textContent = view.actionLabel || "Pull into Margin";
    pull.addEventListener("click", view.onPull);
    drawer.append(pull);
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
