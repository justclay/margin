import { afterEach, describe, expect, it } from "vitest";
import { databaseUrl } from "@/lib/env";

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
