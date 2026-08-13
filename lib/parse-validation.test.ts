import { describe, expect, it } from "vitest";
import {
  AIResultValidationError,
  validateAIParseResult,
} from "./parse-validation";

describe("validateAIParseResult", () => {
  it("accepts a valid transcript", () => {
    expect(
      validateAIParseResult("transcript", {
        records: [
          {
            name: "高等数学",
            code: null,
            credits: 4,
            categoryId: "公共数学",
            status: "passed",
          },
        ],
        warnings: [],
      }),
    ).toMatchObject({ records: [{ name: "高等数学" }] });
  });

  it("rejects unknown fields and invalid values", () => {
    expect(() =>
      validateAIParseResult("recommendation-transcript", {
        records: [
          {
            name: "课程",
            category: null,
            credits: -1,
            finalGrade: null,
            gradePointTotal: null,
            injected: true,
          },
        ],
        warnings: [],
      }),
    ).toThrow(AIResultValidationError);
  });

  it("rejects courses that reference a missing category", () => {
    expect(() =>
      validateAIParseResult("curriculum", {
        curriculum: {
          title: "培养方案",
          school: null,
          major: null,
          cohort: null,
          requiredTotalCredits: 1,
          confirmed: false,
          warnings: [],
          categories: [],
          courses: [
            {
              id: "course-1",
              code: null,
              name: "课程",
              credits: 1,
              categoryId: "missing",
              nature: "required",
              status: "unstarted",
              source: "curriculum",
            },
          ],
        },
        warnings: [],
      }),
    ).toThrow("课程引用了不存在的类别");
  });
});
