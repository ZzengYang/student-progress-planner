import { describe, expect, it } from "vitest";
import { sortCategories } from "./category-order";

describe("category ordering", () => {
  it("sorts common curriculum categories into academic order", () => {
    const categories = [
      { id: "3", name: "专业模块 / 专业核心课", requiredCredits: 15 },
      { id: "2", name: "通识模块 / 公共数学", requiredCredits: 12 },
      { id: "4", name: "创新训练与科学研究 / 毕业论文", requiredCredits: 4 },
      { id: "1", name: "通识模块 / 思想政治理论课", requiredCredits: 21 },
    ];
    expect(sortCategories(categories).map((item) => item.id)).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
  });
});
