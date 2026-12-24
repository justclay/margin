import { describe, expect, it } from "vitest";
import { collectPages, nextLink } from "@/lib/canvas/link";

describe("Canvas Link pagination", () => {
  it("reads rel=next from an RFC 5988 Link header", () => {
    const header =
      '<https://canvas.example/api/v1/courses/1/assignments/2/submissions?page=1&per_page=100>; rel="current",' +
      '<https://canvas.example/api/v1/courses/1/assignments/2/submissions?page=2&per_page=100>; rel="next",' +
      '<https://canvas.example/api/v1/courses/1/assignments/2/submissions?page=3&per_page=100>; rel="last"';
    expect(nextLink(header)).toBe(
      "https://canvas.example/api/v1/courses/1/assignments/2/submissions?page=2&per_page=100",
    );
    expect(nextLink('<https://canvas.example/page=1>; rel="current"')).toBeNull();
    expect(nextLink(null)).toBeNull();
  });

  it("follows next links until the last page", async () => {
    const pages: Record<string, { items: number[]; link: string | null }> = {
      "https://canvas.example/submissions?page=1": {
        items: [1, 2],
        link: "https://canvas.example/submissions?page=2",
      },
      "https://canvas.example/submissions?page=2": {
        items: [3],
        link: null,
      },
    };
    const items = await collectPages({
      firstUrl: "https://canvas.example/submissions?page=1",
      fetchPage: async (url) => pages[url] ?? { items: [], link: null },
    });
    expect(items).toEqual([1, 2, 3]);
  });
});
