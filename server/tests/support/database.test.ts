import { describe, expect, test } from "bun:test";
import { testDatabaseUrlFrom } from "./database";

describe("TEST_DATABASE_URL", () => {
  test("requires an explicit test database URL", () => {
    expect(() => testDatabaseUrlFrom({})).toThrow(/TEST_DATABASE_URL/);
  });

  test("refuses the live development database even when DATABASE_URL names it", () => {
    expect(() =>
      testDatabaseUrlFrom({
        TEST_DATABASE_URL: "postgres://openbot:openbot@localhost:5432/openbot",
        DATABASE_URL: "postgres://openbot:openbot@localhost:5432/openbot_test",
      }),
    ).toThrow(/live openbot database/);
  });

  test("does not read DATABASE_URL as a fallback", () => {
    expect(() =>
      testDatabaseUrlFrom({
        DATABASE_URL: "postgres://openbot:openbot@localhost:5432/openbot_test",
      }),
    ).toThrow(/TEST_DATABASE_URL/);
  });

  test("accepts a dedicated test database", () => {
    expect(
      testDatabaseUrlFrom({
        TEST_DATABASE_URL:
          "postgres://openbot:openbot@localhost:5432/openbot_test",
      }),
    ).toBe("postgres://openbot:openbot@localhost:5432/openbot_test");
  });
  test("rejects the owner local preview", () => {
    expect(() =>
      testDatabaseUrlFrom({
        TEST_DATABASE_URL: "postgres://u:p@127.0.0.1:55439/gn_local_preview",
      }),
    ).toThrow(/disposable/);
  });

  test("rejects cloud databases even with a test name", () => {
    expect(() =>
      testDatabaseUrlFrom({
        TEST_DATABASE_URL: "postgres://u:p@db.example.supabase.co:5432/gn_test",
      }),
    ).toThrow(/loopback/);
  });

  test("rejects connection parameter overrides", () => {
    expect(() =>
      testDatabaseUrlFrom({
        TEST_DATABASE_URL:
          "postgres://u:p@127.0.0.1:55439/gn_test?host=remote.example",
      }),
    ).toThrow(/overrides/);
  });

  test("accepts the fleet's disposable local database", () => {
    const url = "postgres://u:p@127.0.0.1:55439/gn_fix07_test";
    expect(testDatabaseUrlFrom({ TEST_DATABASE_URL: url })).toBe(url);
  });
});
