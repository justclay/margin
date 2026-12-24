import { createServer } from "node:http";
import { URL } from "node:url";

const port = Number(process.env.MOCK_CANVAS_PORT || 3100);
const host = process.env.MOCK_CANVAS_HOST || "127.0.0.1";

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

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (url.pathname === "/" || url.pathname.startsWith("/courses/")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(page());
    return;
  }
  if (url.pathname === "/login") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<html><body>Login to Canvas</body></html>");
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
    const page = Number(url.searchParams.get("page") || "1");
    const per = Number(url.searchParams.get("per_page") || "100");
    const start = (page - 1) * per;
    const slice = submissions.slice(start, start + Math.min(per, 2));
    const nextPage = start + slice.length < submissions.length ? page + 1 : null;
    const headers = { "content-type": "application/json" };
    if (nextPage) {
      headers.Link = `<http://${host}:${port}${url.pathname}?page=${nextPage}&per_page=${per}>; rel="next"`;
    }
    res.writeHead(200, headers);
    res.end(JSON.stringify(slice));
    return;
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
  };
}

function json(res, body) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function page() {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>${assignment.name}</title></head>
  <body>
    <h1>${assignment.name}</h1>
    <p>${course.name}</p>
    <p>This mock Canvas page is only for the Margin extension. It is not the school site.</p>
  </body>
</html>`;
}
