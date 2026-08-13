import { z } from "zod";

const shortText = z.string().trim().min(1).max(300);
const optionalText = z.string().trim().max(300).nullable();
const credits = z.number().finite().min(0).max(100);
const warnings = z.array(z.string().trim().min(1).max(500)).max(200);

const recommendationTranscriptSchema = z
  .object({
    records: z
      .array(
        z
          .object({
            name: shortText,
            category: optionalText,
            credits,
            finalGrade: optionalText,
            gradePointTotal: z.number().finite().min(0).max(1000).nullable(),
          })
          .strict(),
      )
      .max(2000),
    warnings,
  })
  .strict();

const transcriptSchema = z
  .object({
    records: z
      .array(
        z
          .object({
            name: shortText,
            code: optionalText,
            credits,
            categoryId: optionalText,
            status: z.enum(["passed", "failed"]),
          })
          .strict(),
      )
      .max(2000),
    warnings,
  })
  .strict();

const curriculumSchema = z
  .object({
    curriculum: z
      .object({
        title: shortText,
        school: optionalText,
        major: optionalText,
        cohort: optionalText,
        requiredTotalCredits: z.number().finite().min(0).max(1000),
        confirmed: z.boolean(),
        warnings,
        categories: z
          .array(
            z
              .object({
                id: shortText,
                name: shortText,
                requiredCredits: z.number().finite().min(0).max(1000),
              })
              .strict(),
          )
          .max(500),
        courses: z
          .array(
            z
              .object({
                id: shortText,
                code: optionalText,
                name: shortText,
                credits,
                categoryId: shortText,
                nature: z.enum(["required", "elective"]),
                status: z.literal("unstarted"),
                source: z.literal("curriculum"),
              })
              .strict(),
          )
          .max(5000),
      })
      .strict()
      .superRefine((curriculum, context) => {
        const categoryIds = new Set<string>();
        curriculum.categories.forEach((category, index) => {
          if (categoryIds.has(category.id)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["categories", index, "id"],
              message: "课程类别 ID 重复",
            });
          }
          categoryIds.add(category.id);
        });
        const courseIds = new Set<string>();
        curriculum.courses.forEach((course, index) => {
          if (courseIds.has(course.id)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["courses", index, "id"],
              message: "课程 ID 重复",
            });
          }
          if (!categoryIds.has(course.categoryId)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["courses", index, "categoryId"],
              message: "课程引用了不存在的类别",
            });
          }
          courseIds.add(course.id);
        });
      }),
    warnings,
  })
  .strict();

export class AIResultValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIResultValidationError";
  }
}

export function validateAIParseResult(
  type: string,
  value: unknown,
): Record<string, any> {
  const schema =
    type === "recommendation-transcript"
      ? recommendationTranscriptSchema
      : type === "transcript"
        ? transcriptSchema
        : curriculumSchema;
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "结果"}: ${issue.message}`)
      .join("；");
    throw new AIResultValidationError(`AI 返回结构不符合要求：${details}`);
  }
  return result.data as Record<string, any>;
}
