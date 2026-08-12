import type { AppData, Course, CourseStatus } from "./types";
import { sortCategories } from "./category-order";

export function effectiveCredits(course: Course): number {
  return course.transcriptCredits ?? course.credits;
}

export function canCount(course: Course): boolean {
  return course.status === "passed";
}

export function calculateProgress(data: AppData) {
  const curriculum = data.curriculum;
  if (!curriculum) return null;

  const categories = sortCategories(curriculum.categories).map((category) => {
    const courses = curriculum.courses.filter(
      (course) => course.categoryId === category.id,
    );
    const earned = courses
      .filter(canCount)
      .reduce((sum, course) => sum + effectiveCredits(course), 0);
    const counted = Math.min(earned, category.requiredCredits);
    return {
      ...category,
      earned,
      counted,
      excess: Math.max(0, earned - category.requiredCredits),
      percent:
        category.requiredCredits > 0
          ? Math.min(100, (counted / category.requiredCredits) * 100)
          : 0,
    };
  });

  const counted = categories.reduce(
    (sum, category) => sum + category.counted,
    0,
  );
  const totalRequired = curriculum.requiredTotalCredits;
  const statusCredits = curriculum.courses.reduce<Record<CourseStatus, number>>(
    (acc, course) => {
      acc[course.status] += effectiveCredits(course);
      return acc;
    },
    { unstarted: 0, planned: 0, studying: 0, passed: 0, failed: 0 },
  );
  statusCredits.unstarted = Math.max(
    0,
    totalRequired - statusCredits.passed - statusCredits.studying,
  );
  return {
    categories,
    counted,
    totalRequired,
    percent:
      totalRequired > 0 ? Math.min(100, (counted / totalRequired) * 100) : 0,
    statusCredits,
  };
}

export function semesterCredits(data: AppData, semesterId: string): number {
  return (
    data.curriculum?.courses
      .filter(
        (course) =>
          course.semesterId === semesterId && course.status === "planned",
      )
      .reduce((sum, course) => sum + effectiveCredits(course), 0) ?? 0
  );
}

export function normalizeCourseName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, "")
    .replace(/[（）]/g, (value) => (value === "（" ? "(" : ")"))
    .toLowerCase();
}

export function isExactTranscriptMatch(
  transcript: Pick<Course, "name" | "credits" | "categoryId">,
  curriculum: Pick<Course, "name" | "credits" | "categoryId">,
): boolean {
  return (
    normalizeCourseName(transcript.name) ===
      normalizeCourseName(curriculum.name) &&
    transcript.categoryId === curriculum.categoryId &&
    transcript.credits === curriculum.credits
  );
}
