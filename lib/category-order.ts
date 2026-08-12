import type { Category } from "./types";

const ORDER = [
  "思想政治",
  "公共外语",
  "公共数学",
  "数据与信息",
  "通识课程群",
  "公共体育",
  "国际暑期",
  "部类共同",
  "部类基础",
  "专业核心",
  "个性化选修",
  "研究训练",
  "专业实习",
  "毕业论文",
  "毕业设计",
  "公共选修",
  "劳动教育",
  "军事",
  "职业生涯",
  "志愿服务",
];

export function categoryOrder(name: string) {
  const normalized = name.replace(/\s/g, "");
  const index = ORDER.findIndex((keyword) => normalized.includes(keyword));
  if (index >= 0) return index;
  if (normalized.includes("通识")) return 0;
  if (normalized.includes("专业") || normalized.includes("部类")) return 20;
  if (normalized.includes("创新") || normalized.includes("实践")) return 30;
  if (normalized.includes("素质")) return 40;
  return 90;
}

export function sortCategories<T extends Category>(categories: T[]): T[] {
  return [...categories].sort(
    (a, b) =>
      categoryOrder(a.name) - categoryOrder(b.name) ||
      a.name.localeCompare(b.name, "zh-CN"),
  );
}
