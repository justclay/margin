import { describe, expect, it } from "vitest";
import { assignmentIdsFromUrl, looksLikeLoginPage, parseSubmission } from "./parse";
import { nextLink } from "./link";

describe("extension submission parsing", () => {
  it("reads a text entry, a file turn-in, and a missing essay", () => {
    const text = parseSubmission({
      id: 9,
      user_id: 4,
      attempt: 1,
      submitted_at: "2026-12-20T18:00:00Z",
      workflow_state: "submitted",
      submission_type: "online_text_entry",
      body: "<p>The first bell is too early.</p>",
      user: { id: 4, name: "Avery Cole" },
    });
    expect(text?.studentName).toBe("Avery Cole");
    expect(text?.body).toContain("first bell");
    expect(text?.missing).toBe(false);

    const file = parseSubmission({
      user_id: 5,
      submission_type: "online_upload",
      attachments: [
        {
          filename: "essay.docx",
          "content-type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          size: 1200,
          url: "https://canvas.example/files/1/download",
        },
      ],
      user: { name: "Jordan Ellis" },
    });
    expect(file?.attachments[0]?.filename).toBe("essay.docx");
    expect(file?.attachments[0]?.empty).toBe(false);

    const missing = parseSubmission({
      user_id: 6,
      workflow_state: "unsubmitted",
      missing: true,
      user: { sortable_name: "Patel, Samir" },
    });
    expect(missing?.missing).toBe(true);
    expect(missing?.studentName).toBe("Patel, Samir");
  });

  it("keeps a Google Doc URL when Canvas stored no export", () => {
    const parsed = parseSubmission({
      user_id: 7,
      submission_type: "online_url",
      url: "https://docs.google.com/document/d/abc123/edit",
      user: { name: "Riley" },
    });
    expect(parsed?.googleDocUrl).toBe("https://docs.google.com/document/d/abc123");
  });

  it("finds assignment pages and SpeedGrader", () => {
    expect(
      assignmentIdsFromUrl("https://canyons.instructure.com/courses/12/assignments/34"),
    ).toEqual({ courseId: "12", assignmentId: "34" });
    expect(
      assignmentIdsFromUrl(
        "https://canyons.instructure.com/courses/12/gradebook/speed_grader?assignment_id=34",
      ),
    ).toEqual({ courseId: "12", assignmentId: "34" });
    expect(assignmentIdsFromUrl("https://canyons.instructure.com/courses/12")).toBeNull();
  });

  it("treats a login redirect as an expired Canvas session", () => {
    expect(
      looksLikeLoginPage(
        200,
        "text/html",
        "<html>Login to Canvas</html>",
        "https://canvas.example/login",
      ),
    ).toBe(true);
    expect(
      looksLikeLoginPage(401, "application/json", "{}", "https://canvas.example/api"),
    ).toBe(true);
    expect(
      looksLikeLoginPage(200, "application/json", "[]", "https://canvas.example/api/v1"),
    ).toBe(false);
  });
});

describe("extension Link pagination", () => {
  it("follows rel=next", () => {
    expect(
      nextLink(
        '<https://canvas.example/submissions?page=2>; rel="next", <https://canvas.example/submissions?page=4>; rel="last"',
      ),
    ).toBe("https://canvas.example/submissions?page=2");
  });
});
