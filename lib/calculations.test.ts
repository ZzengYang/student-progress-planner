import { describe, expect, it } from "vitest";
import {
  calculateProgress,
  isExactTranscriptMatch,
  semesterCredits,
} from "./calculations";
import { AppData, demoCurriculum, emptyData } from "./types";

function data(): AppData {
  return {
    ...emptyData(),
    curriculum: demoCurriculum(),
    semesters: [{ id: "s1", name: "下一学期" }],
    overloadThreshold: 24,
    updatedAt: "2026-01-01",
  };
}

describe("progress rules", () => {
  it("counts only passed credits and caps each category", () => {
    const current = data();
    current.curriculum!.courses.push({
      id: "extra",
      name: "通识选修",
      credits: 10,
      categoryId: "general",
      nature: "elective",
      status: "passed",
      custom: true,
      countTowardDegree: true,
    });
    const result = calculateProgress(current)!;
    expect(result.categories.find((c) => c.id === "general")?.earned).toBe(14);
    expect(result.categories.find((c) => c.id === "general")?.counted).toBe(8);
    expect(result.categories.find((c) => c.id === "general")?.excess).toBe(6);
    expect(result.counted).toBe(12);
  });

  it("uses confirmed transcript credits", () => {
    const current = data();
    current.curriculum!.courses[0].transcriptCredits = 5;
    expect(calculateProgress(current)!.categories[0].earned).toBe(5);
  });

  it("keeps category progress in sync with passed courses in course management", () => {
    const current = data();
    current.curriculum!.courses.push({
      id: "legacy-import",
      name: "部类基础课测试课程",
      credits: 3,
      categoryId: "core",
      nature: "required",
      status: "passed",
      custom: true,
      countTowardDegree: false,
    });

    expect(
      calculateProgress(current)!.categories.find(
        (category) => category.id === "core",
      )?.earned,
    ).toBe(3);
  });

  it("requires name, category and credits for exact matching", () => {
    const base = {
      name: "高等数学（上）",
      categoryId: "foundation",
      credits: 4,
    };
    expect(
      isExactTranscriptMatch(
        { name: "高等数学(上)", categoryId: "foundation", credits: 4 },
        base,
      ),
    ).toBe(true);
    expect(
      isExactTranscriptMatch(
        { name: "高等数学(上)", categoryId: "general", credits: 4 },
        base,
      ),
    ).toBe(false);
  });

  it("counts only planned courses in semester workload", () => {
    const current = data();
    current.curriculum!.courses[4].status = "planned";
    current.curriculum!.courses[4].semesterId = "s1";
    current.curriculum!.courses[5].status = "passed";
    current.curriculum!.courses[5].semesterId = "s1";
    expect(semesterCredits(current, "s1")).toBe(4);
  });

  it("calculates unstarted credits from total minus passed and studying", () => {
    const current = data();
    const result = calculateProgress(current)!;
    expect(result.statusCredits.passed).toBe(8);
    expect(result.statusCredits.studying).toBe(4);
    expect(result.statusCredits.unstarted).toBe(12);
  });
});
