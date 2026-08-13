import { describe, expect, it } from "vitest";
import { AppDataValidationError, parseAppData } from "./app-data";
import { emptyData } from "./types";

describe("parseAppData", () => {
  it("accepts current application data", () => {
    const data = emptyData();
    expect(parseAppData(data)).toEqual(data);
  });

  it("fills fields missing from an older version", () => {
    const current = emptyData();
    const legacy = {
      version: 1,
      curriculum: null,
      semesters: [],
      overloadThreshold: 24,
      updatedAt: current.updatedAt,
    };
    const migrated = parseAppData(legacy);
    expect(migrated.recommendation.courses).toEqual([]);
    expect(migrated.recommendation.method).toBeNull();
  });

  it("preserves numeric zero in recommendation metrics", () => {
    const data = emptyData();
    data.recommendation.metrics[0].score = 0;
    expect(parseAppData(data).recommendation.metrics[0].score).toBe(0);
  });

  it("rejects malformed backup data", () => {
    expect(() => parseAppData({ curriculum: "invalid" })).toThrow(
      AppDataValidationError,
    );
  });

  it("rejects data from a future unsupported version", () => {
    expect(() => parseAppData({ ...emptyData(), version: 2 })).toThrow(
      "不支持的数据版本",
    );
  });
});
