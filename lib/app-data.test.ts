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

  it("migrates legacy null optional fields without losing course data", () => {
    const data = emptyData();
    data.curriculum = {
      title: "旧培养方案",
      requiredTotalCredits: 3,
      categories: [{ id: "category", name: "专业课", requiredCredits: 3 }],
      courses: [
        {
          id: "course",
          name: "示例课程",
          credits: 3,
          categoryId: "category",
          nature: "required",
          status: "passed",
        },
      ],
      confirmed: true,
      warnings: [],
    };
    const legacy = structuredClone(data) as unknown as {
      curriculum: {
        school: null;
        courses: Array<{ code: null; semesterId: null }>;
      };
    };
    legacy.curriculum.school = null;
    legacy.curriculum.courses[0].code = null;
    legacy.curriculum.courses[0].semesterId = null;

    const migrated = parseAppData(legacy);
    expect(migrated.curriculum?.courses[0].name).toBe("示例课程");
    expect(migrated.curriculum?.courses[0].code).toBeUndefined();
    expect(migrated.curriculum?.courses[0].semesterId).toBeUndefined();
    expect(migrated.curriculum?.school).toBeUndefined();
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
