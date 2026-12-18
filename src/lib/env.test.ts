import { afterEach, describe, expect, it } from "vitest";
import {
  databaseUrl,
  DEFAULT_GEMINI_FALLBACK_MODEL,
  geminiFallbackModel,
  geminiFallbackRates,
} from "@/lib/env";

const KEYS = [
  "DATABASE_URL",
  "DB_HOST",
  "DB_PORT",
  "DB_DATABASE",
  "DB_USERNAME",
  "DB_PASSWORD",
] as const;

describe("databaseUrl", () => {
  const previous = new Map<string, string | undefined>();

  afterEach(() => {
    for (const key of KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    previous.clear();
  });

  function remember() {
    for (const key of KEYS) previous.set(key, process.env[key]);
  }

  it("prefers DATABASE_URL and otherwise builds a mysql URL from DB_*", () => {
    remember();
    process.env.DATABASE_URL = "mysql://explicit:secret@db.example:3306/margin";
    expect(databaseUrl()).toBe("mysql://explicit:secret@db.example:3306/margin");

    delete process.env.DATABASE_URL;
    process.env.DB_HOST = "127.0.0.1";
    process.env.DB_PORT = "3306";
    process.env.DB_DATABASE = "xc_site_1";
    process.env.DB_USERNAME = "xc user";
    process.env.DB_PASSWORD = "p@ss word";
    expect(databaseUrl()).toBe(
      "mysql://xc%20user:p%40ss%20word@127.0.0.1:3306/xc_site_1",
    );
  });
});

describe("gemini fallback configuration", () => {
  const keys = [
    "GEMINI_MODEL",
    "GEMINI_FALLBACK_MODEL",
    "GEMINI_FALLBACK_INPUT_USD_PER_MILLION",
    "GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION",
  ] as const;
  const previous = new Map<string, string | undefined>();

  afterEach(() => {
    for (const key of keys) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    previous.clear();
  });

  function remember() {
    for (const key of keys) previous.set(key, process.env[key]);
  }

  it("defaults to a separate model and skips off, blank, or the same model", () => {
    remember();
    delete process.env.GEMINI_MODEL;
    delete process.env.GEMINI_FALLBACK_MODEL;
    expect(geminiFallbackModel()).toBe(DEFAULT_GEMINI_FALLBACK_MODEL);
    expect(DEFAULT_GEMINI_FALLBACK_MODEL).not.toBe("gemini-3.5-flash-lite");

    process.env.GEMINI_FALLBACK_MODEL = "";
    expect(geminiFallbackModel()).toBeNull();
    process.env.GEMINI_FALLBACK_MODEL = "off";
    expect(geminiFallbackModel()).toBeNull();
    process.env.GEMINI_FALLBACK_MODEL = "NONE";
    expect(geminiFallbackModel()).toBeNull();

    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    process.env.GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
    expect(geminiFallbackModel()).toBeNull();
    expect(geminiFallbackModel("gemini-3.6-flash")).toBeNull();

    delete process.env.GEMINI_FALLBACK_MODEL;
    process.env.GEMINI_MODEL = DEFAULT_GEMINI_FALLBACK_MODEL;
    expect(geminiFallbackModel()).toBeNull();

    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    process.env.GEMINI_FALLBACK_MODEL = "gemini-2.5-flash";
    expect(geminiFallbackModel()).toBe("gemini-2.5-flash");
    expect(geminiFallbackModel("gemini-2.5-flash")).toBeNull();
  });

  it("prices the fallback model, and lets the environment override that price", () => {
    remember();
    delete process.env.GEMINI_FALLBACK_INPUT_USD_PER_MILLION;
    delete process.env.GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION;
    expect(geminiFallbackRates("gemini-3.1-flash-lite")).toEqual({
      inputPerMillion: 0.25,
      outputPerMillion: 1.5,
    });
    expect(geminiFallbackRates("gemini-2.5-flash")).toEqual({
      inputPerMillion: 0.3,
      outputPerMillion: 2.5,
    });
    expect(geminiFallbackRates("gemini-2.5-flash-lite")).toEqual({
      inputPerMillion: 0.1,
      outputPerMillion: 0.4,
    });

    process.env.GEMINI_FALLBACK_INPUT_USD_PER_MILLION = "0.2";
    process.env.GEMINI_FALLBACK_OUTPUT_USD_PER_MILLION = "not-a-number";
    expect(geminiFallbackRates("gemini-2.5-flash-lite")).toEqual({
      inputPerMillion: 0.2,
      outputPerMillion: 0.4,
    });
  });
});
