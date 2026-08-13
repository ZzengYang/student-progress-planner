import type {
  RecommendationCourse,
  RecommendationMethod,
  RecommendationMetric,
} from "./types";

export function numericFinalGrade(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

export function courseCanCalculate(
  course: RecommendationCourse,
  method: RecommendationMethod,
) {
  return course.confirmed && courseHasRequiredData(course, method);
}

export function courseHasRequiredData(
  course: RecommendationCourse,
  method: RecommendationMethod,
) {
  if (!Number.isFinite(course.credits) || course.credits < 0) return false;
  // Letter-grade and pass/fail courses must be explicitly converted to a
  // numeric final grade before they can participate in either calculation.
  if (numericFinalGrade(course.finalGrade) === undefined) return false;
  return method === "gpa"
    ? course.gradePointTotal !== undefined && course.gradePointTotal >= 0
    : true;
}

export function calculateCoreScore(
  courses: RecommendationCourse[],
  method: RecommendationMethod,
) {
  const selected = courses.filter(
    (course) => course.included && courseCanCalculate(course, method),
  );
  const credits = selected.reduce((sum, course) => sum + course.credits, 0);
  const weightedTotal = selected.reduce(
    (sum, course) =>
      sum +
      (method === "gpa"
        ? course.gradePointTotal || 0
        : course.credits * (numericFinalGrade(course.finalGrade) || 0)),
    0,
  );
  return {
    selectedCount: selected.length,
    credits,
    weightedTotal,
    score: credits > 0 ? weightedTotal / credits : 0,
  };
}

export function calculateComposite(metrics: RecommendationMetric[]) {
  const complete = metrics.every(
    (metric) =>
      typeof metric.score === "number" &&
      Number.isFinite(metric.score) &&
      typeof metric.weight === "number" &&
      Number.isFinite(metric.weight),
  );
  const totalWeight = metrics.reduce(
    (sum, metric) => sum + (metric.weight ?? 0),
    0,
  );
  const score = metrics.reduce(
    (sum, metric) =>
      sum + (metric.score ?? 0) * ((metric.weight ?? 0) / 100),
    0,
  );
  return {
    totalWeight,
    score,
    complete,
    valid: complete && Math.abs(totalWeight - 100) < 0.000001,
  };
}

export function coreSelectionSignature(
  courses: RecommendationCourse[],
  method: RecommendationMethod,
) {
  return JSON.stringify({
    method,
    courses: courses
      .filter((course) => course.included)
      .map((course) => ({
        id: course.id,
        name: course.name,
        category: course.category,
        credits: course.credits,
        finalGrade: course.finalGrade,
        gradePointTotal: course.gradePointTotal ?? null,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
}

export function sortCoursesAfterGeneration(
  courses: RecommendationCourse[],
  method: RecommendationMethod,
) {
  const group = (course: RecommendationCourse) =>
    course.included ? 0 : courseHasRequiredData(course, method) ? 1 : 2;
  return courses
    .map((course, index) => ({ course, index }))
    .sort((a, b) => group(a.course) - group(b.course) || a.index - b.index)
    .map(({ course }) => course);
}
