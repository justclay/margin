import { describe, expect, it } from "vitest";
import {
  allowedCanvasDomains,
  canvasOrigin,
  domainIsAllowed,
  normalizeCanvasDomain,
  parseDomainList,
} from "@/lib/canvas/domains";

describe("Canvas domains", () => {
  it("normalizes school and sandbox hosts", () => {
    expect(normalizeCanvasDomain("https://canyons.instructure.com/")).toBe(
      "canyons.instructure.com",
    );
    expect(normalizeCanvasDomain("HTTP://Canvas.Docker/")).toBe("canvas.docker");
    expect(normalizeCanvasDomain("http://localhost:3000")).toBe("localhost:3000");
    expect(canvasOrigin("canvas.docker")).toBe("http://canvas.docker");
    expect(canvasOrigin("canyons.instructure.com")).toBe(
      "https://canyons.instructure.com",
    );
  });

  it("keeps the school domain first and accepts extra sandbox hosts", () => {
    const allowed = allowedCanvasDomains({
      canvasDomain: "canyons.instructure.com",
      canvasExtraDomains: ["http://canvas.docker", "localhost:3000", "canvas.docker"],
    });
    expect(allowed).toEqual([
      "canyons.instructure.com",
      "canvas.docker",
      "localhost:3000",
    ]);
    expect(domainIsAllowed("https://canvas.docker/courses/1", allowed)).toBe(true);
    expect(domainIsAllowed("evil.example", allowed)).toBe(false);
    expect(parseDomainList("canvas.docker\nlocalhost")).toEqual([
      "canvas.docker",
      "localhost",
    ]);
  });
});
