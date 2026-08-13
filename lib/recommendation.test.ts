import { describe, expect, it } from "vitest";
import {
  calculateComposite,
  calculateCoreScore,
  courseHasRequiredData,
  coreSelectionSignature,
  sortCoursesAfterGeneration,
} from "./recommendation";
import type { RecommendationCourse } from "./types";

const courses: RecommendationCourse[] = [
  {
    id: "1",
    name: "课程一",
    category: "专业课",
    credits: 2,
    finalGrade: "90",
    gradePointTotal: 8,
    included: true,
    confirmed: true,
  },
  {
    id: "2",
    name: "课程二",
    category: "专业课",
    credits: 3,
    finalGrade: "80",
    gradePointTotal: 9,
    included: true,
    confirmed: true,
  },
];

describe("recommendation calculations", () => {
  it("calculates GPA from transcript grade-point totals", () => {
    expect(calculateCoreScore(courses, "gpa").score).toBe(3.4);
  });

  it("calculates credit-weighted percentage score", () => {
    expect(calculateCoreScore(courses, "percentage").score).toBe(84);
  });

  it("accepts an explicit zero credit value but rejects a blank sentinel", () => {
    expect(
      courseHasRequiredData({ ...courses[0], credits: 0 }, "gpa"),
    ).toBe(true);
    expect(
      courseHasRequiredData({ ...courses[0], credits: Number.NaN }, "gpa"),
    ).toBe(false);
  });

  it("rejects letter-grade and pass/fail courses until manually converted", () => {
    const passOnly = {
      ...courses[0],
      finalGrade: "P",
      gradePointTotal: 8,
    };
    expect(courseHasRequiredData(passOnly, "gpa")).toBe(false);
    expect(courseHasRequiredData(passOnly, "percentage")).toBe(false);
    expect(calculateCoreScore([passOnly], "gpa").selectedCount).toBe(0);
  });

  it("requires composite weights to total 100", () => {
    expect(
      calculateComposite([
        { id: "a", name: "A", score: 90, weight: 80 },
        { id: "b", name: "B", score: 100, weight: 20 },
      ]),
    ).toEqual({ totalWeight: 100, score: 92, complete: true, valid: true });
  });

  it("keeps blank metric values distinct from zero", () => {
    expect(
      calculateComposite([
        { id: "a", name: "A", score: null, weight: 100 },
      ]),
    ).toEqual({ totalWeight: 100, score: 0, complete: false, valid: false });
  });

  it("detects only changes that affect the selected result", () => {
    const signature = coreSelectionSignature(courses, "gpa");
    expect(
      coreSelectionSignature(
        [
          ...courses,
          { ...courses[0], id: "3", included: false, name: "未选课程" },
        ],
        "gpa",
      ),
    ).toBe(signature);
    expect(coreSelectionSignature(courses, "percentage")).not.toBe(signature);
  });

  it("moves included courses first while preserving group order", () => {
    const mixed = [
      { ...courses[0], id: "a", included: false },
      { ...courses[1], id: "b", included: true },
      { ...courses[0], id: "c", included: false },
      { ...courses[1], id: "d", included: true },
    ];
    expect(
      sortCoursesAfterGeneration(mixed, "gpa").map((course) => course.id),
    ).toEqual(["b", "d", "a", "c"]);
  });
});
