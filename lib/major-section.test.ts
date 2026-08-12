import { describe, expect, it } from "vitest";
import { selectCurriculumEvidence, selectMajorSection } from "./major-section";

describe("major section selection", () => {
  it("selects the occurrence surrounded by curriculum keywords", () => {
    const source = `目录：哲学专业、历史学专业\n${"目录内容".repeat(2000)}\n哲学专业\n培养目标\n课程名称 学分 专业核心 专业必修\n逻辑学 4学分`;
    const result = selectMajorSection(source, "哲学专业", 5000);
    expect(result.found).toBe(true);
    expect(result.occurrences).toBe(2);
    expect(result.text).toContain("逻辑学");
  });

  it("reports when the requested major is absent", () => {
    const result = selectMajorSection("只有历史学专业", "计算机科学与技术专业");
    expect(result.found).toBe(false);
  });

  it("links a major to its preceding discipline curriculum", () => {
    const source = `经济学科大类本科生培养方案\n课程名称 课程编码 学分\n思想道德与法治 BIAPIP0002 3\n${"大类课程".repeat(1000)}\n金融学专业\n培养目标\n课程名称 学分 专业核心\n金融学 3`;
    const result = selectCurriculumEvidence(source, "金融学专业");
    expect(result.disciplineName).toBe("经济学科大类");
    expect(result.disciplineText).toContain("思想道德与法治");
    expect(result.text).toContain("金融学");
  });

  it("prefers the directory relationship over a misleading preceding chapter", () => {
    const source = `目录\n经济学科大类本科生培养方案\n金融学专业\n管理学科大类本科生培养方案\n工商管理专业\n${"目录".repeat(2000)}\n经济学科大类本科生培养方案\n课程名称 课程编码 学分\n金融学 A001 3\n${"经济课程".repeat(1000)}\n管理学科大类本科生培养方案\n课程名称 课程编码 学分\n管理学 B001 3\n${"管理课程".repeat(1000)}\n金融学专业\n培养目标\n专业核心课程名称 学分`;
    const result = selectCurriculumEvidence(source, "金融学专业");
    expect(result.disciplineName).toBe("经济学科大类");
    expect(result.disciplineText).toContain("金融学 A001");
  });
});
