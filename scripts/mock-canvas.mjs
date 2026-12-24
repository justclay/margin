import { createServer } from "node:http";
import { URL } from "node:url";

const port = Number(process.env.MOCK_CANVAS_PORT || 3100);
const host = process.env.MOCK_CANVAS_HOST || "127.0.0.1";
const csrfToken = process.env.MOCK_CANVAS_CSRF || "mock-csrf-token";
const failUser = String(process.env.MOCK_CANVAS_FAIL_USER || "2");
const failStatus = Number(process.env.MOCK_CANVAS_FAIL_STATUS || 500);

const course = { id: 101, name: "Language Arts 11 — Sandbox", term: { name: "Sandbox" } };
const assignment = {
  id: 202,
  name: "Later start time",
  description:
    "<p>Should our school move the first bell later? Take a position and support it.</p>",
  points_possible: 20,
  grading_type: "points",
  post_manually: true,
  rubric_settings: { id: 303, title: "Later start time" },
  rubric: [
    {
      id: "claim",
      description: "Claim",
      points: 8,
      ratings: [
        {
          description: "Clear",
          long_description: "The position is easy to find.",
          points: 8,
        },
        { description: "Missing", points: 0 },
      ],
    },
    {
      id: "evidence",
      description: "Evidence",
      points: 12,
      ratings: [
        {
          description: "Enough",
          long_description: "Reasons and examples support the claim.",
          points: 12,
        },
        { description: "Thin", points: 4 },
      ],
    },
  ],
};

const essays = {
  1: "Our first bell should move to 8:30. I fall asleep in first period even when I go to bed on time.",
  2: "I do not think a later start fixes the problem people say it fixes. Practice would end after dark.",
  3: "The school should start later, and it should say why in the schedule itself.",
};

const submissions = [
  submission(1, "Avery Cole", { body: `<p>${essays[1]}</p>` }),
  submission(2, "Jordan Ellis", { body: `<p>${essays[2]}</p>` }),
  submission(3, "Samir Patel", { body: `<p>${essays[3]}</p>` }),
  submission(4, "Riley Chen", { missing: true, workflow_state: "unsubmitted" }),
];

let failEnabled = process.env.MOCK_CANVAS_FAIL === "1";
const files = new Map();
let nextFileId = 900;

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (
    req.method === "GET" &&
    (url.pathname === "/" || url.pathname.startsWith("/courses/"))
  ) {
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "set-cookie": `_csrf_token=${encodeURIComponent(csrfToken)}; Path=/`,
    });
    res.end(page());
    return;
  }
  if (url.pathname === "/login") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<html><body>Login to Canvas</body></html>");
    return;
  }
  if (req.method === "POST" && url.pathname === "/mock/fail") {
    const body = await readBody(req);
    failEnabled = body.includes("on");
    res.writeHead(303, {
      location: `/courses/${course.id}/assignments/${assignment.id}`,
    });
    res.end();
    return;
  }
  if (url.pathname === `/api/v1/courses/${course.id}`) {
    return json(res, course);
  }
  if (url.pathname === `/api/v1/courses/${course.id}/assignments/${assignment.id}`) {
    return json(res, assignment);
  }
  if (
    url.pathname ===
    `/api/v1/courses/${course.id}/assignments/${assignment.id}/submissions`
  ) {
    const pageNum = Number(url.searchParams.get("page") || "1");
    const per = Number(url.searchParams.get("per_page") || "100");
    const start = (pageNum - 1) * per;
    const slice = submissions.slice(start, start + Math.min(per, 2));
    const nextPage = start + slice.length < submissions.length ? pageNum + 1 : null;
    const headers = { "content-type": "application/json" };
    if (nextPage) {
      headers.Link = `<http://${host}:${port}${url.pathname}?page=${nextPage}&per_page=${per}>; rel="next"`;
    }
    res.writeHead(200, headers);
    res.end(JSON.stringify(slice));
    return;
  }

  const commentFile = url.pathname.match(
    /^\/api\/v1\/courses\/(\d+)\/assignments\/(\d+)\/submissions\/(\d+)\/comments\/files$/,
  );
  if (commentFile && req.method === "POST") {
    if (!csrfOk(req)) return csrfFail(res);
    const userId = commentFile[3];
    const body = JSON.parse((await readBody(req)) || "{}");
    const id = nextFileId++;
    files.set(String(id), {
      id,
      userId,
      name: body.name || "essay-feedback.pdf",
      size: body.size || 0,
    });
    return json(res, {
      upload_url: `http://${host}:${port}/mock/upload/${id}`,
      upload_params: { key: String(id) },
      file_param: "file",
    });
  }

  const upload = url.pathname.match(/^\/mock\/upload\/(\d+)$/);
  if (upload && req.method === "POST") {
    const id = upload[1];
    const stored = files.get(id) || { id: Number(id), name: "essay-feedback.pdf" };
    files.set(id, stored);
    return json(res, { id: Number(id), display_name: stored.name });
  }

  const put = url.pathname.match(
    /^\/api\/v1\/courses\/(\d+)\/assignments\/(\d+)\/submissions\/(\d+)$/,
  );
  if (put && req.method === "PUT") {
    if (!csrfOk(req)) return csrfFail(res);
    const userId = put[3];
    if (failEnabled && userId === failUser) {
      res.writeHead(failStatus, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "simulated failure" }));
      return;
    }
    const raw = await readBody(req);
    const params = new URLSearchParams(raw);
    const row = submissions.find((item) => String(item.user_id) === userId);
    if (!row) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not found" }));
      return;
    }
    row.grade = params.get("submission[posted_grade]");
    row.posted_grade = row.grade;
    const comment = params.get("comment[text_comment]");
    const fileIds = params.getAll("comment[file_ids][]");
    row.submission_comments = row.submission_comments || [];
    if (comment || fileIds.length > 0) {
      row.submission_comments.push({
        comment: comment || "",
        attachments: fileIds.map((id) => files.get(id)).filter(Boolean),
      });
    }
    const rubric = {};
    for (const [key, value] of params.entries()) {
      const match = key.match(/^rubric_assessment\[([^\]]+)\]\[(points|comments)\]$/);
      if (!match) continue;
      rubric[match[1]] = rubric[match[1]] || {};
      rubric[match[1]][match[2]] = match[2] === "points" ? Number(value) : value;
    }
    if (Object.keys(rubric).length > 0) row.rubric_assessment = rubric;
    row.workflow_state = "graded";
    return json(res, row);
  }

  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

server.listen(port, host, () => {
  console.log(
    `Mock Canvas at http://${host}:${port}/courses/${course.id}/assignments/${assignment.id}`,
  );
});

function submission(userId, name, extra) {
  return {
    id: 1000 + userId,
    user_id: userId,
    attempt: extra.missing ? null : 1,
    submitted_at: extra.missing ? null : "2026-12-20T18:00:00Z",
    workflow_state: extra.workflow_state || "submitted",
    submission_type: extra.missing ? null : "online_text_entry",
    body: extra.body || null,
    missing: Boolean(extra.missing),
    attachments: [],
    user: { id: userId, name },
    submission_comments: [],
  };
}

function json(res, body) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function csrfOk(req) {
  const header = req.headers["x-csrf-token"];
  return header === csrfToken;
}

function csrfFail(res) {
  res.writeHead(422, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "Invalid authenticity token" }));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function page() {
  const rows = submissions
    .map((row) => {
      const comments = (row.submission_comments || [])
        .map((comment) => {
          const files = (comment.attachments || []).map((file) => file.name).join(", ");
          return `<li>${escapeHtml(comment.comment || "")}${
            files ? ` · file: ${escapeHtml(files)}` : ""
          }</li>`;
        })
        .join("");
      const rubric = row.rubric_assessment
        ? `<pre>${escapeHtml(JSON.stringify(row.rubric_assessment, null, 2))}</pre>`
        : "";
      return `<article>
        <h2>${escapeHtml(row.user.name)}</h2>
        <p>Grade: ${escapeHtml(row.posted_grade || "—")}</p>
        <ul>${comments || "<li>No comments yet</li>"}</ul>
        ${rubric}
      </article>`;
    })
    .join("");
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>${assignment.name}</title></head>
  <body>
    <h1>${assignment.name}</h1>
    <p>${course.name}</p>
    <p>This mock Canvas page is only for the Margin extension. It is not the school site.</p>
    <form method="post" action="/mock/fail">
      <label><input type="checkbox" name="fail" value="on" ${
        failEnabled ? "checked" : ""
      }> Simulate a failed return for Jordan Ellis</label>
      <button type="submit">Save</button>
    </form>
    ${rows}
  </body>
</html>`;
}

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
