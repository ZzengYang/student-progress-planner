import { describe, expect, it } from "vitest";
import { cleanCurriculum } from "./curriculum-cleanup";
import { demoCurriculum } from "./types";

describe("curriculum cleanup", () => {
  it("converts requirement rows into categories instead of courses", () => {
    const curriculum = demoCurriculum();
    curriculum.courses.push({
      id: "group",
      name: "公共数学",
      credits: 12,
      categoryId: "general",
      nature: "required",
      status: "unstarted",
    });
    const cleaned = cleanCurriculum(curriculum);
    expect(cleaned.courses.some((course) => course.name === "公共数学")).toBe(
      false,
    );
    expect(
      cleaned.categories.some(
        (category) =>
          category.name === "公共数学" && category.requiredCredits === 12,
      ),
    ).toBe(true);
  });
});
