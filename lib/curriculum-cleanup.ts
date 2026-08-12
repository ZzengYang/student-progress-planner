import type { Curriculum } from "./types";
import { sortCategories } from "./category-order";

const GROUP_NAMES = [
  "思想政治理论课",
  "公共外语",
  "公共数学",
  "数据与信息技术平台",
  "通识课程群",
  "公共体育",
  "国际暑期学校全英文课",
  "部类共同课",
  "部类基础课",
  "专业核心课",
  "个性化选修课",
];

function normalized(value: string) {
  return value.replace(/[\s（）()①②③④⑤⑥⑦]/g, "");
}

export function isCourseGroupName(name: string) {
  const candidate = normalized(name);
  return GROUP_NAMES.some((group) => candidate === normalized(group));
}

export function cleanCurriculum(curriculum: Curriculum): Curriculum {
  const pseudoCourses = curriculum.courses.filter(
    (course) => !course.code && isCourseGroupName(course.name),
  );
  const categories = [...curriculum.categories];
  for (const course of pseudoCourses) {
    if (
      !categories.some((category) =>
        normalized(category.name).includes(normalized(course.name)),
      )
    ) {
      categories.push({
        id: `group-${categories.length + 1}`,
        name: course.name,
        requiredCredits: course.credits,
      });
    }
  }
  const warnings = [...curriculum.warnings];
  if (pseudoCourses.length)
    warnings.push(
      `已将 ${pseudoCourses.map((course) => `“${course.name}”`).join("、")} 从具体课程改判为课程类别；请确认其具体课程是否已从学科大类课程表提取。`,
    );
  return {
    ...curriculum,
    categories: sortCategories(categories),
    courses: curriculum.courses.filter(
      (course) => !pseudoCourses.includes(course),
    ),
    warnings,
  };
}
