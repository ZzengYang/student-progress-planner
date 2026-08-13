export type CourseStatus =
  | "unstarted"
  | "planned"
  | "studying"
  | "passed"
  | "failed";
export type CourseNature = "required" | "elective";

export interface Category {
  id: string;
  name: string;
  requiredCredits: number;
}

export interface Course {
  id: string;
  code?: string;
  name: string;
  credits: number;
  categoryId: string;
  nature: CourseNature;
  status: CourseStatus;
  semesterId?: string;
  custom?: boolean;
  countTowardDegree?: boolean;
  transcriptCredits?: number;
  source?: "curriculum" | "transcript" | "manual";
}

export interface Semester {
  id: string;
  name: string;
}

export interface Curriculum {
  title: string;
  school?: string;
  major?: string;
  cohort?: string;
  requiredTotalCredits: number;
  categories: Category[];
  courses: Course[];
  confirmed: boolean;
  warnings: string[];
}

export type RecommendationMethod = "gpa" | "percentage";

export interface RecommendationCourse {
  id: string;
  name: string;
  category: string;
  credits: number;
  finalGrade: string;
  gradePointTotal?: number;
  included: boolean;
  confirmed: boolean;
}

export interface RecommendationMetric {
  id: string;
  name: string;
  score: number | null;
  weight: number | null;
  coreSource?: boolean;
  manualOverride?: boolean;
}

export interface GeneratedCoreScore {
  signature: string;
  method: RecommendationMethod;
  score: number;
  selectedCount: number;
  credits: number;
  weightedTotal: number;
  generatedAt: string;
}

export interface RecommendationData {
  method: RecommendationMethod | null;
  courses: RecommendationCourse[];
  metrics: RecommendationMetric[];
  generatedCore?: GeneratedCoreScore;
}

export interface AppData {
  version: 1;
  curriculum: Curriculum | null;
  semesters: Semester[];
  overloadThreshold: number;
  recommendation: RecommendationData;
  updatedAt: string;
}

export const emptyData = (): AppData => ({
  version: 1,
  curriculum: null,
  semesters: [],
  overloadThreshold: 24,
  recommendation: {
    method: null,
    courses: [],
    metrics: [
      {
        id: "core-score",
        name: "核心课成绩",
        score: 0,
        weight: 80,
        coreSource: true,
        manualOverride: false,
      },
      { id: "research", name: "科研竞赛", score: 0, weight: 10 },
      { id: "quality", name: "素质拓展", score: 0, weight: 10 },
    ],
  },
  updatedAt: new Date().toISOString(),
});

export const demoCurriculum = (): Curriculum => ({
  title: "计算机科学与技术专业培养方案（示例）",
  school: "示例大学",
  major: "计算机科学与技术",
  cohort: "2024级",
  requiredTotalCredits: 24,
  confirmed: true,
  warnings: [],
  categories: [
    { id: "general", name: "通识教育", requiredCredits: 8 },
    { id: "foundation", name: "专业基础", requiredCredits: 8 },
    { id: "core", name: "专业核心", requiredCredits: 8 },
  ],
  courses: [
    {
      id: "c1",
      code: "GE101",
      name: "大学英语",
      credits: 4,
      categoryId: "general",
      nature: "required",
      status: "passed",
      source: "curriculum",
    },
    {
      id: "c2",
      code: "GE102",
      name: "思想道德与法治",
      credits: 4,
      categoryId: "general",
      nature: "required",
      status: "studying",
      source: "curriculum",
    },
    {
      id: "c3",
      code: "CS101",
      name: "程序设计基础",
      credits: 4,
      categoryId: "foundation",
      nature: "required",
      status: "passed",
      source: "curriculum",
    },
    {
      id: "c4",
      code: "MA101",
      name: "高等数学",
      credits: 4,
      categoryId: "foundation",
      nature: "required",
      status: "unstarted",
      source: "curriculum",
    },
    {
      id: "c5",
      code: "CS201",
      name: "数据结构",
      credits: 4,
      categoryId: "core",
      nature: "required",
      status: "unstarted",
      source: "curriculum",
    },
    {
      id: "c6",
      code: "CS202",
      name: "计算机网络",
      credits: 4,
      categoryId: "core",
      nature: "elective",
      status: "unstarted",
      source: "curriculum",
    },
  ],
});
