import { describe, expect, it } from "vitest";
import { canvasWriteHeaders, hasCustomMarginHeader, readCsrfToken } from "./csrf";
import { returnDelayMs } from "./pace";
import { gradeFormBody, returnSignedOffWork } from "./return";

describe("CSRF and Canvas headers", () => {
  it("URL-decodes the Canvas csrf cookie", () => {
    expect(readCsrfToken("foo=1; _csrf_token=abc%2Bdef; bar=2")).toBe("abc+def");
  });

  it("never adds a custom Margin header", () => {
    const headers = canvasWriteHeaders("token");
    expect(headers["X-CSRF-Token"]).toBe("token");
    expect(hasCustomMarginHeader(headers)).toBe(false);
    expect(Object.keys(headers).some((key) => key.toLowerCase().includes("margin"))).toBe(
      false,
    );
  });
});

describe("return pacing and writes", () => {
  it("uses a zero delay when tests ask for it", () => {
    expect(returnDelayMs(() => 0.5, 0, 0)).toBe(0);
  });

  it("writes posted grade, comment, and rubric rows, then retries only failures", async () => {
    const calls: { url: string; method?: string; headers: Record<string, string> }[] = [];
    const students = [
      student("s1", "1", "Avery Cole", 18),
      student("s2", "2", "Jordan Ellis", 14),
    ];
    let jordanFails = true;
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = Object.fromEntries(
        Object.entries((init?.headers ?? {}) as Record<string, string>),
      );
      calls.push({ url, method: init?.method, headers });
      if (url.includes("/submissions/2") && jordanFails) {
        return new Response("nope", { status: 500 });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const first = await returnSignedOffWork({
      origin: "http://localhost:3100",
      courseId: "101",
      assignmentId: "202",
      submissions: students,
      deps: {
        fetch: fetchMock,
        cookieHeader: () => "_csrf_token=mock-csrf-token",
        delayMs: () => 0,
        sleep: async () => undefined,
      },
    });
    expect(first.map((row) => row.status)).toEqual(["returned", "error"]);
    expect(
      calls.every((call) => call.headers["X-CSRF-Token"] === "mock-csrf-token"),
    ).toBe(true);
    expect(
      calls.every((call) =>
        Object.keys(call.headers).every(
          (key) => !key.toLowerCase().startsWith("x-margin"),
        ),
      ),
    ).toBe(true);
    const averyPut = calls.find((call) => call.url.endsWith("/submissions/1"));
    expect(averyPut?.method).toBe("PUT");

    jordanFails = false;
    const retry = await returnSignedOffWork({
      origin: "http://localhost:3100",
      courseId: "101",
      assignmentId: "202",
      submissions: [students[1]!],
      deps: {
        fetch: fetchMock,
        cookieHeader: () => "_csrf_token=mock-csrf-token",
        delayMs: () => 0,
      },
    });
    expect(retry[0]?.status).toBe("returned");
  });

  it("builds a Canvas form without a Margin link", () => {
    const body = gradeFormBody(student("s1", "1", "Avery Cole", 18));
    expect(body.get("submission[posted_grade]")).toBe("18");
    expect(body.get("comment[text_comment]")).toBe("Clear claim.");
    expect(body.get("rubric_assessment[claim][points]")).toBe("8");
    expect(body.toString()).not.toContain("margin");
    expect(body.toString()).not.toContain("http");
  });
});

function student(
  submissionId: string,
  canvasUserId: string,
  studentName: string,
  postedGrade: number,
) {
  return {
    submissionId,
    canvasUserId,
    studentName,
    postedGrade,
    commentText: "Clear claim.",
    rubricAssessment: { claim: { points: 8, comments: "Easy to find." } },
    includePdf: false,
    pdfFilename: "avery-cole-feedback.pdf",
  };
}
