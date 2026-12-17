import { describe, expect, it } from "vitest";
import { mysqlPoolOptions } from "@/lib/db";
import { databaseUrl } from "@/lib/env";

describe("mysqlPoolOptions", () => {
  it("decodes a mysql URL, including characters xCloud puts in passwords", () => {
    const options = mysqlPoolOptions(
      "mysql://xc%20user:p%40ss%2Fword%231@127.0.0.1:3306/xc_site_1",
    );
    expect(options.user).toBe("xc user");
    expect(options.password).toBe("p@ss/word#1");
    expect(options.host).toBe("127.0.0.1");
    expect(options.port).toBe(3306);
    expect(options.database).toBe("xc_site_1");
    expect(options.charset).toBe("utf8mb4");
    expect(options.timezone).toBe("Z");
    expect(options.allowPublicKeyRetrieval).toBe(true);
  });

  it("turns xCloud DB_* variables into the same pool options", () => {
    const keys = [
      "DATABASE_URL",
      "DB_HOST",
      "DB_PORT",
      "DB_DATABASE",
      "DB_USERNAME",
      "DB_PASSWORD",
    ] as const;
    const previous = new Map(keys.map((key) => [key, process.env[key]]));
    delete process.env.DATABASE_URL;
    process.env.DB_HOST = "127.0.0.1";
    process.env.DB_PORT = "3306";
    process.env.DB_DATABASE = "xc_site_1";
    process.env.DB_USERNAME = "xc user";
    process.env.DB_PASSWORD = "p@ss/word#1";
    try {
      const options = mysqlPoolOptions(databaseUrl());
      expect(options.user).toBe("xc user");
      expect(options.password).toBe("p@ss/word#1");
      expect(options.database).toBe("xc_site_1");
      expect(options.host).toBe("127.0.0.1");
      expect(options.port).toBe(3306);
    } finally {
      for (const key of keys) {
        const value = previous.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
