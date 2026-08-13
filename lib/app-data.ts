import { z } from "zod";
import { AppData, emptyData } from "./types";

const finiteNumber = z.number().finite();
const identifier = z.string().min(1).max(300);

const categorySchema = z.object({
  id: identifier,
  name: z.string().max(300),
  requiredCredits: finiteNumber.min(0).max(1000),
});

const courseSchema = z.object({
  id: identifier,
  code: z.string().max(300).optional(),
  name: z.string().max(300),
  credits: finiteNumber.min(0).max(100),
  categoryId: z.string().max(300),
  nature: z.enum(["required", "elective"]).default("required"),
  status: z
    .enum(["unstarted", "planned", "studying", "passed", "failed"])
    .default("unstarted"),
  semesterId: z.string().max(300).optional(),
  custom: z.boolean().optional(),
  countTowardDegree: z.boolean().optional(),
  transcriptCredits: finiteNumber.min(0).max(100).optional(),
  source: z.enum(["curriculum", "transcript", "manual"]).optional(),
});

const curriculumSchema = z.object({
  title: z.string().max(500),
  school: z.string().max(300).optional(),
  major: z.string().max(300).optional(),
  cohort: z.string().max(100).optional(),
  requiredTotalCredits: finiteNumber.min(0).max(1000),
  categories: z.array(categorySchema).max(500),
  courses: z.array(courseSchema).max(5000),
  confirmed: z.boolean(),
  warnings: z.array(z.string().max(1000)).max(500),
});

const recommendationCourseSchema = z.object({
  id: identifier,
  name: z.string().max(300),
  category: z.string().max(300),
  credits: finiteNumber.min(0).max(100),
  finalGrade: z.string().max(100),
  gradePointTotal: finiteNumber.min(0).max(1000).optional(),
  included: z.boolean(),
  confirmed: z.boolean(),
});

const metricSchema = z.object({
  id: identifier,
  name: z.string().max(300),
  score: finiteNumber.nullable(),
  weight: finiteNumber.nullable(),
  coreSource: z.boolean().optional(),
  manualOverride: z.boolean().optional(),
});

const generatedCoreSchema = z.object({
  signature: z.string().max(10_000),
  method: z.enum(["gpa", "percentage"]),
  score: finiteNumber,
  selectedCount: z.number().int().min(0).max(5000),
  credits: finiteNumber.min(0),
  weightedTotal: finiteNumber,
  generatedAt: z.string().max(100),
});

const appDataSchema = z.object({
  version: z.literal(1),
  curriculum: curriculumSchema.nullable(),
  semesters: z
    .array(z.object({ id: identifier, name: z.string().max(300) }))
    .max(100),
  overloadThreshold: finiteNumber.min(0).max(100),
  recommendation: z.object({
    method: z.enum(["gpa", "percentage"]).nullable(),
    courses: z.array(recommendationCourseSchema).max(5000),
    metrics: z.array(metricSchema).max(100),
    generatedCore: generatedCoreSchema.optional(),
  }),
  updatedAt: z.string().max(100),
});

export class AppDataValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppDataValidationError";
  }
}

export function parseAppData(value: unknown): AppData {
  if (!value || typeof value !== "object")
    throw new AppDataValidationError("数据不是有效对象");

  const fallback = emptyData();
  const source = value as Record<string, unknown>;
  if (source.version !== undefined && source.version !== 1)
    throw new AppDataValidationError(
      `不支持的数据版本：${String(source.version)}`,
    );
  const recommendationSource =
    source.recommendation && typeof source.recommendation === "object"
      ? (source.recommendation as Record<string, unknown>)
      : {};
  const generatedCore = recommendationSource.generatedCore;
  const migrated = {
    ...fallback,
    ...source,
    version: 1 as const,
    recommendation: {
      ...fallback.recommendation,
      ...recommendationSource,
      method: generatedCore
        ? (recommendationSource.method ??
          (generatedCore as Record<string, unknown>).method ??
          null)
        : (recommendationSource.method ?? null),
    },
    updatedAt:
      typeof source.updatedAt === "string" ? source.updatedAt : fallback.updatedAt,
  };

  const result = appDataSchema.safeParse(migrated);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "数据"}: ${issue.message}`)
      .join("；");
    throw new AppDataValidationError(`本地数据结构无效：${details}`);
  }
  return result.data as AppData;
}
