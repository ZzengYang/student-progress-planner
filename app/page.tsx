"use client";

import {
  ChangeEvent,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleGauge,
  Download,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trophy,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  calculateProgress,
  effectiveCredits,
  semesterCredits,
} from "@/lib/calculations";
import { readJsonResponse } from "@/lib/api-response";
import {
  AppData,
  Category,
  Course,
  CourseStatus,
  Curriculum,
  demoCurriculum,
  emptyData,
} from "@/lib/types";
import { clearData, loadData, saveData } from "@/lib/storage";
import { parseAppData } from "@/lib/app-data";
import { sortCategories } from "@/lib/category-order";
import {
  ParseReviewDialog,
  type ParseReview,
} from "@/components/parse-review-dialog";
import { RecommendationCalculator } from "@/components/recommendation-calculator";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

type Tab =
  | "dashboard"
  | "courses"
  | "plan"
  | "recommendation"
  | "import"
  | "settings";
const nav: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "进度看板", icon: LayoutDashboard },
  { id: "plan", label: "学期规划", icon: CalendarDays },
  { id: "recommendation", label: "推免综测", icon: Trophy },
  { id: "settings", label: "AI 与数据", icon: Settings },
];

const statusMeta: Record<CourseStatus, { label: string; cls: string }> = {
  passed: { label: "已通过", cls: "green" },
  studying: { label: "在修", cls: "blue" },
  planned: { label: "计划修读", cls: "purple" },
  unstarted: { label: "未修", cls: "gray" },
  failed: { label: "未通过", cls: "red" },
};

const uid = () => crypto.randomUUID();

export default function Home() {
  const [data, setData] = useState<AppData>(emptyData());
  const [hydrated, setHydrated] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [storageError, setStorageError] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">(
    "saved",
  );
  const [tab, setTab] = useState<Tab>("dashboard");
  const [mobileNav, setMobileNav] = useState(false);
  const [courseView, setCourseView] = useState<"courses" | "categories">(
    "courses",
  );
  const [courseNavOpen, setCourseNavOpen] = useState(true);
  const latestData = useRef(data);
  const saveRevision = useRef(0);

  useEffect(() => {
    let active = true;
    setStorageError("");
    loadData()
      .then((stored) => {
        if (!active) return;
        setData(stored);
        latestData.current = stored;
        setHydrated(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setHydrated(false);
        setStorageError(
          error instanceof Error ? error.message : "读取本地数据失败",
        );
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);
  useEffect(() => {
    latestData.current = data;
    if (!hydrated) return;
    const revision = ++saveRevision.current;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      saveData(data)
        .then(() => {
          if (revision === saveRevision.current) setSaveState("saved");
        })
        .catch(() => {
          if (revision === saveRevision.current) setSaveState("error");
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [data, hydrated]);
  useEffect(() => {
    const flushWhenHidden = () => {
      if (!hydrated || document.visibilityState !== "hidden") return;
      const revision = ++saveRevision.current;
      setSaveState("saving");
      void saveData(latestData.current)
        .then(() => {
          if (revision === saveRevision.current) setSaveState("saved");
        })
        .catch(() => {
          if (revision === saveRevision.current) setSaveState("error");
        });
    };
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () =>
      document.removeEventListener("visibilitychange", flushWhenHidden);
  }, [hydrated]);
  useEffect(() => {
    const stopNumberStepping = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        (event.key === "ArrowUp" || event.key === "ArrowDown")
      ) {
        event.preventDefault();
      }
    };
    const stopNumberWheel = (event: WheelEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        document.activeElement === target
      ) {
        target.blur();
      }
    };
    document.addEventListener("keydown", stopNumberStepping);
    document.addEventListener("wheel", stopNumberWheel, { passive: true });
    return () => {
      document.removeEventListener("keydown", stopNumberStepping);
      document.removeEventListener("wheel", stopNumberWheel);
    };
  }, []);

  const update = (fn: (current: AppData) => AppData) =>
    setData((current) => fn(current));
  const progress = useMemo(() => calculateProgress(data), [data]);

  if (storageError)
    return (
      <main className="loading storage-recovery" role="alert">
        <AlertTriangle size={32} />
        <h1>无法读取本地数据</h1>
        <p>{storageError}</p>
        <p>为避免覆盖原有内容 应用已暂停自动保存</p>
        <button
          className="primary"
          onClick={() => setLoadAttempt((attempt) => attempt + 1)}
        >
          重试读取
        </button>
      </main>
    );
  if (!hydrated) return <main className="loading">正在载入本地数据</main>;
  if (!data.curriculum)
    return (
      <Onboarding
        onCreate={(curriculum) => setData({ ...emptyData(), curriculum })}
      />
    );

  return (
    <div className="app-shell">
      <aside className={mobileNav ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <div className="brand-mark">
            <GraduationCap size={22} />
          </div>
          <div>
            <strong>
              学业航线 <i className="beta-badge">测试版</i>
            </strong>
            <span>Graduation Planner</span>
          </div>
        </div>
        <nav>
          {nav
            .filter((item) => item.id === "dashboard")
            .map((item) => (
              <button
                key={item.id}
                className={tab === item.id ? "nav-item active" : "nav-item"}
                onClick={() => {
                  setTab(item.id);
                  setMobileNav(false);
                }}
              >
                <item.icon size={19} />
                {item.label}
              </button>
            ))}
          <button
            className={
              tab === "courses" || tab === "import"
                ? "nav-item active"
                : "nav-item"
            }
            aria-expanded={courseNavOpen}
            aria-controls="course-management-nav"
            onClick={() => setCourseNavOpen((open) => !open)}
          >
            <BookOpen size={19} />
            课程管理
            <ChevronDown
              className={courseNavOpen ? "nav-chevron open" : "nav-chevron"}
              size={16}
            />
          </button>
          {courseNavOpen && (
            <div className="nav-children" id="course-management-nav">
              <button
                className={
                  tab === "courses" && courseView === "courses" ? "active" : ""
                }
                onClick={() => {
                  setCourseView("courses");
                  setTab("courses");
                  setMobileNav(false);
                }}
              >
                课程列表
              </button>
              <button
                className={
                  tab === "courses" && courseView === "categories"
                    ? "active"
                    : ""
                }
                onClick={() => {
                  setCourseView("categories");
                  setTab("courses");
                  setMobileNav(false);
                }}
              >
                课程类别
              </button>
              <button
                className={tab === "import" ? "active" : ""}
                onClick={() => {
                  setTab("import");
                  setMobileNav(false);
                }}
              >
                文件导入 <i>AI</i>
              </button>
            </div>
          )}
          {nav
            .filter((item) => item.id !== "dashboard")
            .map((item) => (
              <button
                key={item.id}
                className={tab === item.id ? "nav-item active" : "nav-item"}
                onClick={() => {
                  setTab(item.id);
                  setMobileNav(false);
                }}
              >
                <item.icon size={19} />
                {item.label}
                {item.id === "import" && <i>AI</i>}
              </button>
            ))}
        </nav>
        <div className="sidebar-foot">
          {(data.curriculum.title.includes("示例") ||
            data.curriculum.school === "示例大学") && (
            <button
              className="exit-demo"
              onClick={() => {
                if (!confirm("退出示例并返回初始页面吗？示例中的操作不会保留"))
                  return;
                void clearData()
                  .then(() => {
                    setData(emptyData());
                    setTab("dashboard");
                  })
                  .catch((error) =>
                    alert(error instanceof Error ? error.message : "清除失败"),
                  );
              }}
            >
              <RotateCcw size={16} />
              退出示例
            </button>
          )}
          <div
            className={`privacy save-${saveState}`}
            role="status"
            aria-live="polite"
          >
            {saveState === "error" ? (
              <AlertTriangle size={16} />
            ) : (
              <Check size={16} />
            )}
            <div>
              <b>
                {saveState === "saving"
                  ? "正在保存本地数据"
                  : saveState === "error"
                    ? "本地保存失败"
                    : "数据已保存到本地"}
              </b>
              <span>
                {saveState === "error"
                  ? "请勿关闭页面 修改内容后会自动重试"
                  : "AI 解析仅发送提取文本"}
              </span>
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button
            className="icon-btn mobile-only"
            aria-label={mobileNav ? "关闭导航菜单" : "打开导航菜单"}
            aria-expanded={mobileNav}
            onClick={() => setMobileNav(!mobileNav)}
          >
            <Menu />
          </button>
          <div>
            <p>
              {data.curriculum.school || "我的大学"} ·{" "}
              {data.curriculum.cohort || "个人培养方案"}
            </p>
            <h1>
              {tab === "courses"
                ? courseView === "categories"
                  ? "课程类别"
                  : "课程列表"
                : tab === "import"
                  ? "文件导入"
                  : nav.find((item) => item.id === tab)?.label}
            </h1>
          </div>
          <div
            className="major-badge"
            title={data.curriculum.major || "尚未填写专业"}
          >
            <span>修读专业</span>
            <b>{data.curriculum.major || "尚未填写"}</b>
          </div>
        </header>
        <div className="content">
          {tab === "dashboard" && progress && (
            <Dashboard data={data} progress={progress} go={setTab} />
          )}
          {tab === "courses" && (
            <Courses data={data} update={update} view={courseView} />
          )}
          {tab === "plan" && <Planner data={data} update={update} />}
          {tab === "recommendation" && (
            <RecommendationCalculator data={data} update={update} />
          )}
          {tab === "import" && <Importer data={data} update={update} />}
          {tab === "settings" && (
            <DataSettings
              data={data}
              update={update}
              reset={() => {
                void clearData()
                  .then(() => setData(emptyData()))
                  .catch((error) =>
                    alert(error instanceof Error ? error.message : "清除失败"),
                  );
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function Onboarding({
  onCreate,
}: {
  onCreate: (curriculum: Curriculum) => void;
}) {
  const [mode, setMode] = useState<"choice" | "manual">("choice");
  const [form, setForm] = useState({
    title: "",
    school: "",
    major: "",
    cohort: "",
    credits: 0,
  });
  if (mode === "manual")
    return (
      <div className="onboarding">
        <div className="setup-card">
          <button className="link" onClick={() => setMode("choice")}>
            ← 返回
          </button>
          <span className="eyebrow">手动建档</span>
          <h1>创建你的培养方案</h1>
          <p>先填写基本信息，课程类别与课程稍后在课程管理中添加</p>
          <div className="form-grid">
            <label className="wide">
              方案名称
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="如：2024级计算机科学与技术培养方案"
              />
            </label>
            <label>
              学校
              <input
                value={form.school}
                onChange={(e) => setForm({ ...form, school: e.target.value })}
              />
            </label>
            <label>
              专业
              <input
                value={form.major}
                onChange={(e) => setForm({ ...form, major: e.target.value })}
              />
            </label>
            <label>
              年级
              <input
                value={form.cohort}
                onChange={(e) => setForm({ ...form, cohort: e.target.value })}
                placeholder="2024级"
              />
            </label>
            <label>
              毕业总学分
              <input
                type="number"
                value={form.credits || ""}
                onChange={(e) =>
                  setForm({ ...form, credits: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <button
            className="primary wide-btn"
            disabled={!form.title || !form.credits}
            onClick={() =>
              onCreate({
                title: form.title,
                school: form.school,
                major: form.major,
                cohort: form.cohort,
                requiredTotalCredits: form.credits,
                categories: [],
                courses: [],
                confirmed: true,
                warnings: [],
              })
            }
          >
            创建并进入看板 <ChevronRight size={18} />
          </button>
        </div>
      </div>
    );
  return (
    <div className="onboarding">
      <div className="welcome">
        <div className="hero-icon">
          <GraduationCap size={32} />
        </div>
        <span className="eyebrow">你的毕业进度，一目了然</span>
        <h1>
          规划每一学分，
          <br />
          <em>走稳毕业每一步</em>
        </h1>
        <p>导入培养方案与成绩单，快速看清完成进度、课程缺口，并安排未来学期</p>
        <div className="choice-grid">
          <button
            className="choice primary-choice"
            onClick={() => onCreate(demoCurriculum())}
          >
            <Sparkles />
            <div>
              <b>体验示例方案</b>
              <span>立即查看完整功能，可随时清空</span>
            </div>
            <ChevronRight />
          </button>
          <button className="choice" onClick={() => setMode("manual")}>
            <FileText />
            <div>
              <b>手动创建方案</b>
              <span>从基本信息开始建立</span>
            </div>
            <ChevronRight />
          </button>
        </div>
        <small>AI 文件解析可在进入应用后的「文件导入」使用</small>
      </div>
    </div>
  );
}

function Dashboard({
  data,
  progress,
  go,
}: {
  data: AppData;
  progress: NonNullable<ReturnType<typeof calculateProgress>>;
  go: (tab: Tab) => void;
}) {
  return (
    <>
      <section className="hero-card">
        <div>
          <span className="eyebrow">
            {data.curriculum?.major || "当前培养方案"}
          </span>
          <h2>
            你已完成 <em>{progress.counted}</em> 学分
          </h2>
          <p>
            距离培养方案要求还差{" "}
            {Math.max(0, progress.totalRequired - progress.counted)}{" "}
            学分，继续保持节奏
          </p>
          <div className="hero-actions">
            <button className="primary" onClick={() => go("plan")}>
              规划下学期 <ChevronRight size={17} />
            </button>
            <button className="secondary" onClick={() => go("courses")}>
              更新课程状态
            </button>
          </div>
        </div>
        <div
          className="ring"
          style={
            { "--p": `${progress.percent * 3.6}deg` } as React.CSSProperties
          }
        >
          <div>
            <b>{Math.round(progress.percent)}%</b>
            <span>总体进度</span>
          </div>
        </div>
      </section>
      <section className="stat-grid">
        {(
          [
            ["passed", "已通过"],
            ["studying", "在修"],
            ["planned", "已规划"],
            ["unstarted", "未修"],
          ] as Array<[CourseStatus, string]>
        ).map(([key, label]) => (
          <div className={`stat ${statusMeta[key].cls}`} key={key}>
            <span>{label}</span>
            <b>
              {progress.statusCredits[key]}
              <small> 学分</small>
            </b>
          </div>
        ))}
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">分类进度</span>
            <h3>各模块完成情况</h3>
          </div>
          <CircleGauge />
        </div>
        <div className="progress-list">
          {progress.categories.length ? (
            progress.categories.map((category) => (
              <div key={category.id}>
                <div className="progress-label">
                  <b>{category.name}</b>
                  <span>
                    {category.earned} / {category.requiredCredits} 学分
                    {category.excess > 0 && <i> +{category.excess} 超额</i>}
                  </span>
                </div>
                <div className="bar">
                  <i style={{ width: `${category.percent}%` }} />
                </div>
              </div>
            ))
          ) : (
            <Empty text="尚未添加课程类别" />
          )}
        </div>
      </section>
    </>
  );
}

function Courses({
  data,
  update,
  view,
}: {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
  view: "courses" | "categories";
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CourseStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [planningIds, setPlanningIds] = useState<string[] | null>(null);
  const [planningSemester, setPlanningSemester] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const orderedCategories = sortCategories(data.curriculum?.categories || []);
  const categoryIndexes = new Map(
    orderedCategories.map((category, index) => [category.id, index]),
  );
  const courses = (data.curriculum?.courses || [])
    .filter(
      (course) =>
        (filter === "all" || course.status === filter) &&
        (categoryFilter === "all" || course.categoryId === categoryFilter) &&
        course.name.toLowerCase().includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        (categoryIndexes.get(a.categoryId) ?? Number.MAX_SAFE_INTEGER) -
          (categoryIndexes.get(b.categoryId) ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name, "zh-CN"),
    );
  const visibleIds = new Set(courses.map((course) => course.id));
  const visibleSelected = selected.filter((id) => visibleIds.has(id));
  useEffect(() => {
    setSelected([]);
  }, [query, filter, categoryFilter, view]);
  const changeStatus = (
    ids: string[],
    status: CourseStatus,
    semesterId?: string,
  ) =>
    update((d) => ({
      ...d,
      curriculum: d.curriculum
        ? {
            ...d.curriculum,
            courses: d.curriculum.courses.map((c) =>
              ids.includes(c.id)
                ? {
                    ...c,
                    status,
                    semesterId: status === "planned" ? semesterId : undefined,
                  }
                : c,
            ),
          }
        : null,
    }));
  const requestStatusChange = (ids: string[], status: CourseStatus) => {
    if (status !== "planned") {
      changeStatus(ids, status);
      setSelected([]);
      return;
    }
    if (!data.semesters.length) {
      alert("请先在学期规划中添加学期 再安排计划修读课程");
      return;
    }
    setPlanningIds(ids);
    setPlanningSemester(data.semesters[0]?.id || "");
  };
  if (view === "categories")
    return <CategoryManager data={data} update={update} />;
  return (
    <>
      <div className="toolbar">
        <div className="search">
          <Search size={18} />
          <input
            placeholder="搜索课程名称"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="filter-row">
          <button
            className={filter === "all" ? "active" : ""}
            onClick={() => setFilter("all")}
          >
            全部
          </button>
          {Object.entries(statusMeta).map(([key, val]) => (
            <button
              key={key}
              className={filter === key ? "active" : ""}
              onClick={() => setFilter(key as CourseStatus)}
            >
              {val.label}
            </button>
          ))}
        </div>
        <button className="primary" onClick={() => setAdding(true)}>
          <Plus size={17} />
          新增课程
        </button>
      </div>
      {visibleSelected.length > 0 && (
        <div className="bulk">
          <b>已选择 {visibleSelected.length} 门</b>
          <span>批量设为</span>
          {Object.entries(statusMeta).map(([key, val]) => (
            <button
              key={key}
              onClick={() => {
                requestStatusChange(visibleSelected, key as CourseStatus);
              }}
            >
              {val.label}
            </button>
          ))}
          <button onClick={() => setSelected([])}>
            <X size={16} />
          </button>
        </div>
      )}
      <section className="table-card course-table">
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="选择当前筛选结果中的全部课程"
                  checked={
                    courses.length > 0 &&
                    visibleSelected.length === courses.length
                  }
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? courses.map((c) => c.id) : [],
                    )
                  }
                />
              </th>
              <th>课程</th>
              <th>
                <label className="category-filter">
                  <span>类别</span>
                  <select
                    aria-label="筛选课程类别"
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value)}
                  >
                    <option value="all">全部类别</option>
                    {orderedCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
              </th>
              <th>学分</th>
              <th>状态</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {courses.map((course) => (
              <tr key={course.id}>
                <td data-label="选择">
                  <input
                    type="checkbox"
                    aria-label={`选择课程 ${course.name}`}
                    checked={selected.includes(course.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, course.id]
                          : selected.filter((id) => id !== course.id),
                      )
                    }
                  />
                </td>
                <td data-label="课程">
                  <b>{course.name}</b>
                  {course.custom && <small>用户自行认定</small>}
                </td>
                <td data-label="类别">
                  {data.curriculum?.categories.find(
                    (c) => c.id === course.categoryId,
                  )?.name || "未分类"}
                </td>
                <td data-label="学分">{effectiveCredits(course)}</td>
                <td data-label="状态">
                  <select
                    className={`status-select ${statusMeta[course.status].cls}`}
                    value={course.status}
                    onChange={(e) =>
                      requestStatusChange(
                        [course.id],
                        e.target.value as CourseStatus,
                      )
                    }
                  >
                    {Object.entries(statusMeta).map(([key, val]) => (
                      <option key={key} value={key}>
                        {val.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td data-label="操作">
                  <div className="row-actions">
                    <button
                      className="icon-btn edit"
                      title="修改课程基本信息"
                      aria-label={`修改课程 ${course.name}`}
                      onClick={() => setEditing(course)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-btn danger"
                      title="删除课程"
                      aria-label={`删除课程 ${course.name}`}
                      onClick={() =>
                        update((d) => ({
                          ...d,
                          curriculum: d.curriculum
                            ? {
                                ...d.curriculum,
                                courses: d.curriculum.courses.filter(
                                  (c) => c.id !== course.id,
                                ),
                              }
                            : null,
                        }))
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!courses.length && <Empty text="没有符合条件的课程" />}
      </section>
      {planningIds && (
        <PlanSemesterModal
          semesters={data.semesters}
          value={planningSemester}
          onChange={setPlanningSemester}
          close={() => setPlanningIds(null)}
          confirm={() => {
            changeStatus(planningIds, "planned", planningSemester);
            setSelected([]);
            setPlanningIds(null);
          }}
        />
      )}
      {adding && (
        <CourseModal
          data={data}
          close={() => setAdding(false)}
          save={(course) => {
            update((d) => ({
              ...d,
              curriculum: d.curriculum
                ? {
                    ...d.curriculum,
                    courses: [...d.curriculum.courses, course],
                  }
                : null,
            }));
            setAdding(false);
          }}
        />
      )}
      {editing && (
        <CourseModal
          data={data}
          initial={editing}
          close={() => setEditing(null)}
          save={(course) => {
            update((d) => ({
              ...d,
              curriculum: d.curriculum
                ? {
                    ...d.curriculum,
                    courses: d.curriculum.courses.map((item) =>
                      item.id === course.id ? course : item,
                    ),
                  }
                : null,
            }));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function PlanSemesterModal({
  semesters,
  value,
  onChange,
  close,
  confirm,
}: {
  semesters: AppData["semesters"];
  value: string;
  onChange: (value: string) => void;
  close: () => void;
  confirm: () => void;
}) {
  const dialogRef = useDialogA11y<HTMLElement>(close);
  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <section
        ref={dialogRef}
        className="modal compact-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-semester-title"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="modal-close"
          aria-label="关闭指定学期对话框"
          onClick={close}
        >
          <X />
        </button>
        <h2 id="plan-semester-title">指定计划修读学期</h2>
        <p>计划修读课程必须归入一个学期</p>
        <label>
          学期
          <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            {semesters.map((semester) => (
              <option key={semester.id} value={semester.id}>
                {semester.name}
              </option>
            ))}
          </select>
        </label>
        <div className="modal-actions">
          <button onClick={close}>取消</button>
          <button className="primary" disabled={!value} onClick={confirm}>
            确认安排
          </button>
        </div>
      </section>
    </div>
  );
}

function CategoryManager({
  data,
  update,
}: {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}) {
  const [editing, setEditing] = useState<Category | null | "new">(null);
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(
    null,
  );
  const progress = calculateProgress(data);
  const categories = sortCategories(data.curriculum?.categories || []);
  function remove(category: Category) {
    const used = data.curriculum?.courses.filter(
      (course) => course.categoryId === category.id,
    ).length;
    if (used) {
      alert(
        `“${category.name}”下仍有 ${used} 门课程，请先在课程列表中修改这些课程的类别`,
      );
      return;
    }
    if (!confirm(`确定删除课程类别“${category.name}”吗？`)) return;
    update((current) => ({
      ...current,
      curriculum: current.curriculum
        ? (() => {
            const categories = current.curriculum.categories.filter(
              (item) => item.id !== category.id,
            );
            return {
              ...current.curriculum,
              categories,
              requiredTotalCredits: categories.reduce(
                (sum, item) => sum + item.requiredCredits,
                0,
              ),
            };
          })()
        : null,
    }));
  }
  return (
    <>
      <div className="category-toolbar">
        <div>
          <span className="eyebrow">培养方案模块</span>
          <h2>课程类别管理</h2>
          <p>这里的修改会同步到进度看板和所有课程的类别选择器</p>
        </div>
        <button className="primary" onClick={() => setEditing("new")}>
          <Plus size={17} />
          新增类别
        </button>
      </div>
      <section className="table-card category-table">
        <table>
          <thead>
            <tr>
              <th>课程类别</th>
              <th>要求学分</th>
              <th>已完成</th>
              <th>课程数量</th>
              <th>完成率</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => {
              const item = progress?.categories.find(
                (row) => row.id === category.id,
              );
              const categoryCourses = (data.curriculum?.courses || [])
                .filter((course) => course.categoryId === category.id)
                .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
              const isExpanded = expandedCategoryId === category.id;
              return (
                <Fragment key={category.id}>
                  <tr
                    className={
                      isExpanded ? "category-row expanded" : "category-row"
                    }
                  >
                    <td>
                      <button
                        className="category-name-button"
                        onClick={() =>
                          setExpandedCategoryId(isExpanded ? null : category.id)
                        }
                      >
                        <span>
                          <b>{category.name}</b>
                          <small>点击查看具体课程</small>
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    </td>
                    <td>{category.requiredCredits} 学分</td>
                    <td>{item?.earned || 0} 学分</td>
                    <td>{categoryCourses.length} 门</td>
                    <td>
                      <div className="mini-progress">
                        <i style={{ width: `${item?.percent || 0}%` }} />
                      </div>
                      <small>{Math.round(item?.percent || 0)}%</small>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="icon-btn view"
                          title={isExpanded ? "收起具体课程" : "查看具体课程"}
                          onClick={() =>
                            setExpandedCategoryId(
                              isExpanded ? null : category.id,
                            )
                          }
                        >
                          <BookOpen size={16} />
                        </button>
                        <button
                          className="icon-btn edit"
                          title="修改课程类别"
                          onClick={() => setEditing(category)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="icon-btn danger"
                          title="删除课程类别"
                          onClick={() => remove(category)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="category-course-row">
                      <td colSpan={6}>
                        {categoryCourses.length ? (
                          <div className="category-course-list">
                            {categoryCourses.map((course) => (
                              <div key={course.id}>
                                <b>{course.name}</b>
                                <span>{effectiveCredits(course)} 学分</span>
                                <em className={statusMeta[course.status].cls}>
                                  {statusMeta[course.status].label}
                                </em>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="category-course-empty">
                            该类别暂时没有具体课程
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {!categories.length && <Empty text="尚未创建课程类别" />}
      </section>
      {editing && (
        <CategoryModal
          initial={editing === "new" ? undefined : editing}
          close={() => setEditing(null)}
          save={(category) => {
            update((current) => ({
              ...current,
              curriculum: current.curriculum
                ? (() => {
                    const categories = sortCategories(
                      editing === "new"
                        ? [...current.curriculum.categories, category]
                        : current.curriculum.categories.map((item) =>
                            item.id === category.id ? category : item,
                          ),
                    );
                    return {
                      ...current.curriculum,
                      categories,
                      requiredTotalCredits: categories.reduce(
                        (sum, item) => sum + item.requiredCredits,
                        0,
                      ),
                    };
                  })()
                : null,
            }));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function CategoryModal({
  initial,
  close,
  save,
}: {
  initial?: Category;
  close: () => void;
  save: (category: Category) => void;
}) {
  const [name, setName] = useState(initial?.name || "");
  const [credits, setCredits] = useState(initial?.requiredCredits || 0);
  const dialogRef = useDialogA11y<HTMLDivElement>(close);
  return (
    <div className="modal-bg" onMouseDown={close}>
      <div
        ref={dialogRef}
        className="modal category-modal"
        role="dialog"
        aria-modal="true"
        aria-label={initial ? "修改课程类别" : "新增课程类别"}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">培养方案模块</span>
            <h3>{initial ? "修改课程类别" : "新增课程类别"}</h3>
          </div>
          <button className="icon-btn" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="form-grid">
          <label className="wide">
            类别名称
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="如：通识模块 / 公共数学"
            />
          </label>
          <label className="wide">
            最低学分要求
            <input
              type="number"
              min="0"
              step="0.5"
              value={credits || ""}
              onChange={(event) => setCredits(Number(event.target.value))}
            />
          </label>
        </div>
        <button
          className="primary wide-btn"
          disabled={!name.trim() || credits < 0}
          onClick={() =>
            save({
              id: initial?.id || uid(),
              name: name.trim(),
              requiredCredits: credits,
            })
          }
        >
          {initial ? "保存修改" : "创建类别"}
        </button>
      </div>
    </div>
  );
}

function CourseModal({
  data,
  initial,
  close,
  save,
}: {
  data: AppData;
  initial?: Course;
  close: () => void;
  save: (c: Course) => void;
}) {
  const cats = data.curriculum?.categories || [];
  const [form, setForm] = useState({
    name: initial?.name || "",
    credits: initial ? effectiveCredits(initial) : 0,
    categoryId: initial?.categoryId || cats[0]?.id || "",
  });
  const dialogRef = useDialogA11y<HTMLDivElement>(close);
  return (
    <div className="modal-bg" onMouseDown={close}>
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={initial ? "修改课程" : "新增课程"}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">
              {initial ? "课程基本信息" : "自定义课程"}
            </span>
            <h3>{initial ? "修改课程" : "新增课程"}</h3>
          </div>
          <button className="icon-btn" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="form-grid">
          <label className="wide">
            课程名称
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            学分
            <input
              type="number"
              value={form.credits || ""}
              onChange={(e) =>
                setForm({ ...form, credits: Number(e.target.value) })
              }
            />
          </label>
          <label>
            所属类别
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            >
              <option value="">未分类</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="primary wide-btn"
          disabled={!form.name || !form.credits}
          onClick={() =>
            save({
              ...initial,
              id: initial?.id || uid(),
              name: form.name,
              code: initial?.code,
              credits: form.credits,
              categoryId: form.categoryId,
              nature: initial?.nature || "elective",
              status: initial?.status || "unstarted",
              semesterId: initial?.semesterId,
              transcriptCredits:
                initial?.transcriptCredits !== undefined
                  ? form.credits
                  : undefined,
              custom: initial?.custom ?? true,
              countTowardDegree: true,
              source: initial?.source || "manual",
            })
          }
        >
          {initial ? "保存修改" : "保存课程"}
        </button>
      </div>
    </div>
  );
}

function Planner({
  data,
  update,
}: {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}) {
  const [name, setName] = useState("");
  const available =
    data.curriculum?.courses.filter(
      (c) => c.status === "unstarted" || c.status === "failed",
    ) || [];
  const assign = (id: string, semesterId: string) =>
    update((d) => ({
      ...d,
      curriculum: d.curriculum
        ? {
            ...d.curriculum,
            courses: d.curriculum.courses.map((c) =>
              c.id === id ? { ...c, status: "planned", semesterId } : c,
            ),
          }
        : null,
    }));
  return (
    <>
      <div className="planner-top">
        <div>
          <span className="eyebrow">未来安排</span>
          <h2>把剩余课程分配到每个学期</h2>
          <p>系统只统计学分负担，开课安排与先修要求请自行确认</p>
        </div>
        <div className="add-sem">
          <input
            placeholder="如：大三上学期"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="primary"
            disabled={!name}
            onClick={() => {
              update((d) => ({
                ...d,
                semesters: [...d.semesters, { id: uid(), name }],
              }));
              setName("");
            }}
          >
            <Plus size={17} />
            添加学期
          </button>
        </div>
      </div>
      <section className="panel planner-threshold">
        <div>
          <span className="eyebrow">负担提醒</span>
          <h3>单学期学分提醒线</h3>
          <p>超过阈值仅提示，不会阻止安排课程</p>
        </div>
        <div className="threshold">
          <input
            type="range"
            min="12"
            max="40"
            value={data.overloadThreshold}
            onChange={(e) =>
              update((d) => ({
                ...d,
                overloadThreshold: Number(e.target.value),
              }))
            }
          />
          <b>{data.overloadThreshold} 学分</b>
        </div>
      </section>
      <div className="semester-grid">
        {data.semesters.map((sem) => {
          const credits = semesterCredits(data, sem.id);
          const planned =
            data.curriculum?.courses.filter(
              (c) => c.semesterId === sem.id && c.status === "planned",
            ) || [];
          return (
            <section
              className={
                credits > data.overloadThreshold
                  ? "semester overloaded"
                  : "semester"
              }
              key={sem.id}
            >
              <div className="semester-head">
                <div>
                  <CalendarDays />
                  <div>
                    <h3>{sem.name}</h3>
                    <span>{planned.length} 门课程</span>
                  </div>
                </div>
                <button
                  className="icon-btn danger"
                  onClick={() =>
                    update((d) => ({
                      ...d,
                      semesters: d.semesters.filter((s) => s.id !== sem.id),
                      curriculum: d.curriculum
                        ? {
                            ...d.curriculum,
                            courses: d.curriculum.courses.map((c) =>
                              c.semesterId === sem.id
                                ? {
                                    ...c,
                                    status: "unstarted",
                                    semesterId: undefined,
                                  }
                                : c,
                            ),
                          }
                        : null,
                    }))
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="credit-total">
                <b>{credits}</b>
                <span>/ {data.overloadThreshold} 学分提醒线</span>
              </div>
              {credits > data.overloadThreshold && (
                <div className="warning">
                  <AlertTriangle size={16} />
                  本学期负担较高
                </div>
              )}
              <div className="planned-list">
                {planned.map((c) => (
                  <div key={c.id}>
                    <span>
                      {c.name}
                      <small>{effectiveCredits(c)} 学分</small>
                    </span>
                    <button
                      className="icon-btn"
                      onClick={() =>
                        update((d) => ({
                          ...d,
                          curriculum: d.curriculum
                            ? {
                                ...d.curriculum,
                                courses: d.curriculum.courses.map((x) =>
                                  x.id === c.id
                                    ? {
                                        ...x,
                                        status: "unstarted",
                                        semesterId: undefined,
                                      }
                                    : x,
                                ),
                              }
                            : null,
                        }))
                      }
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <select
                value=""
                onChange={(e) =>
                  e.target.value && assign(e.target.value, sem.id)
                }
              >
                <option value="">＋ 添加课程到本学期</option>
                {available.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {effectiveCredits(c)} 学分
                  </option>
                ))}
              </select>
            </section>
          );
        })}
        {!data.semesters.length && (
          <div className="empty-plan">
            <CalendarDays size={38} />
            <h3>还没有未来学期</h3>
            <p>在上方输入学期名称，开始安排剩余课程</p>
          </div>
        )}
      </div>
    </>
  );
}

function Importer({
  data,
  update,
}: {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
}) {
  const [type, setType] = useState<"curriculum" | "transcript">("curriculum");
  const [targetMajor, setTargetMajor] = useState(data.curriculum?.major || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [review, setReview] = useState<ParseReview | null>(null);
  const input = useRef<HTMLInputElement>(null);
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("type", type);
      if (type === "curriculum") form.append("targetMajor", targetMajor.trim());
      const provider = sessionStorage.getItem("ai-provider") || "openai";
      const apiKey =
        sessionStorage.getItem("ai-api-key") ||
        sessionStorage.getItem("openai-api-key") ||
        "";
      const model =
        sessionStorage.getItem("ai-model") ||
        sessionStorage.getItem("openai-model") ||
        "gpt-4.1-mini";
      const res = await fetch("/api/parse", {
        method: "POST",
        body: form,
        headers: {
          ...(apiKey ? { "x-openai-key": apiKey } : {}),
          "x-openai-model": model,
          "x-ai-provider": provider,
        },
      });
      const result = await readJsonResponse(res);
      if (!res.ok) throw new Error(result.error || "解析失败");
      if (type === "curriculum" && result.curriculum) {
        setReview({
          type: "curriculum",
          curriculum: result.curriculum,
          warnings: result.warnings || [],
        });
        setMessage("");
      } else if (type === "transcript" && result.records) {
        setReview({
          type: "transcript",
          records: result.records,
          warnings: result.warnings || [],
        });
        setMessage("");
      } else
        setMessage(
          result.message ||
            "已提取文件，但需要配置 OPENAI_API_KEY 才能结构化解析",
        );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "解析失败");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }
  return (
    <>
      {review && (
        <ParseReviewDialog
          review={review}
          data={data}
          onCancel={() => setReview(null)}
          onConfirm={(curriculum) => {
            update((current) => ({ ...current, curriculum }));
            setMessage(
              review.type === "curriculum"
                ? `已确认并导入 ${curriculum.courses.length} 门课程`
                : "成绩单匹配结果已写入学分进度",
            );
            setReview(null);
          }}
        />
      )}
      <div className="import-tabs">
        <button
          className={type === "curriculum" ? "active" : ""}
          onClick={() => setType("curriculum")}
        >
          培养方案
        </button>
        <button
          className={type === "transcript" ? "active" : ""}
          onClick={() => setType("transcript")}
        >
          成绩单
        </button>
      </div>
      <section className="upload-card">
        <div className="upload-icon">
          {busy ? <RotateCcw className="spin" /> : <Upload />}
        </div>
        <span className="eyebrow">
          {type === "curriculum"
            ? "AI 结构化解析"
            : "仅分析学分进度，不分析 GPA"}
        </span>
        <h2>
          {busy
            ? "正在提取与解析…"
            : `上传${type === "curriculum" ? "培养方案" : "成绩单"}`}
        </h2>
        <p>
          支持文字型 PDF 和 DOCX；扫描型 PDF 的结果可能不完整，所有 AI
          结果均需人工确认
        </p>
        {type === "curriculum" && (
          <label className="target-major-field">
            <span>目标专业名称</span>
            <input
              value={targetMajor}
              onChange={(event) => setTargetMajor(event.target.value)}
              placeholder="请输入完整专业名称，如：哲学专业"
            />
            <small>整本培养方案包含多个专业时，系统将先定位此专业再解析</small>
          </label>
        )}
        <input
          ref={input}
          hidden
          type="file"
          accept=".pdf,.docx"
          onChange={upload}
        />
        <button
          className="primary"
          disabled={busy || (type === "curriculum" && !targetMajor.trim())}
          onClick={() => input.current?.click()}
        >
          <FileText size={18} />
          选择文件
        </button>
        {message && <div className="result-note">{message}</div>}
      </section>
      <div className="trust-grid">
        <div>
          <Check />
          <b>严格匹配</b>
          <span>名称、类别、学分全部一致才自动匹配</span>
        </div>
        <div>
          <AlertTriangle />
          <b>人工确认</b>
          <span>模糊、缺少类别或学分冲突均不自动处理</span>
        </div>
        <div>
          <FileText />
          <b>隐私克制</b>
          <span>确认后不保存原始文件和具体成绩</span>
        </div>
      </div>
    </>
  );
}

function AISettings() {
  const providerDefaults = {
    openai: {
      label: "OpenAI",
      model: "gpt-4.1-mini",
      hint: "OpenAI Platform API Key",
    },
    deepseek: {
      label: "DeepSeek",
      model: "deepseek-chat",
      hint: "DeepSeek 开放平台 API Key",
    },
    kimi: {
      label: "Kimi",
      model: "kimi-k3",
      hint: "Kimi API 开放平台 API Key",
    },
  } as const;
  type Provider = keyof typeof providerDefaults;
  const [provider, setProvider] = useState<Provider>("openai");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("gpt-4.1-mini");
  const [status, setStatus] = useState<"idle" | "testing" | "ok" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    const savedProvider = (sessionStorage.getItem("ai-provider") ||
      "openai") as Provider;
    setProvider(savedProvider in providerDefaults ? savedProvider : "openai");
    setKey(
      sessionStorage.getItem("ai-api-key") ||
        sessionStorage.getItem("openai-api-key") ||
        "",
    );
    setModel(
      sessionStorage.getItem("ai-model") ||
        sessionStorage.getItem("openai-model") ||
        providerDefaults[savedProvider]?.model ||
        "gpt-4.1-mini",
    );
  }, []);

  async function connect() {
    if (!key.trim()) return;
    setStatus("testing");
    setMessage("");
    try {
      const response = await fetch("/api/ai/test", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-openai-key": key.trim(),
          "x-ai-provider": provider,
        },
        body: JSON.stringify({ model: model.trim() || "gpt-4.1-mini" }),
      });
      const result = await readJsonResponse(response);
      if (!response.ok) {
        const parts = [
          typeof result.error === "string" ? result.error : "连接失败",
          typeof result.suggestion === "string"
            ? `建议：${result.suggestion}`
            : "",
          typeof result.detail === "string"
            ? `供应商信息：${result.detail}`
            : "",
        ].filter(Boolean);
        throw new Error(parts.join("；"));
      }
      sessionStorage.setItem("ai-provider", provider);
      sessionStorage.setItem("ai-api-key", key.trim());
      sessionStorage.setItem(
        "ai-model",
        model.trim() || providerDefaults[provider].model,
      );
      setStatus("ok");
      setMessage("连接成功文件导入将使用此会话中的 AI 配置");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "连接失败");
    }
  }

  function disconnect() {
    sessionStorage.removeItem("ai-api-key");
    sessionStorage.removeItem("ai-model");
    sessionStorage.removeItem("openai-api-key");
    sessionStorage.removeItem("openai-model");
    setKey("");
    setStatus("idle");
    setMessage("已移除当前会话中的 API Key");
  }

  return (
    <section className="panel ai-settings">
      <div className="panel-head">
        <div>
          <span className="eyebrow">AI 接入</span>
          <h3>连接 AI 模型服务</h3>
        </div>
        <span className={`connection-state ${status}`}>
          {status === "ok"
            ? "已连接"
            : status === "testing"
              ? "连接中"
              : "未连接"}
        </span>
      </div>
      <p>密钥只保存在当前浏览器会话，不写入本地数据库或备份</p>
      <div className="ai-form">
        <label>
          模型供应商
          <select
            value={provider}
            onChange={(event) => {
              const next = event.target.value as Provider;
              setProvider(next);
              setModel(providerDefaults[next].model);
              setKey("");
              setStatus("idle");
              setMessage("");
            }}
          >
            {Object.entries(providerDefaults).map(([id, item]) => (
              <option key={id} value={id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          API Key
          <input
            type="password"
            autoComplete="off"
            placeholder={providerDefaults[provider].hint}
            value={key}
            onChange={(event) => {
              setKey(event.target.value);
              setStatus("idle");
            }}
          />
        </label>
        <label>
          模型
          <input
            value={model}
            onChange={(event) => {
              setModel(event.target.value);
              setStatus("idle");
            }}
            placeholder={providerDefaults[provider].model}
          />
        </label>
      </div>
      <div className="button-row">
        <button
          className="primary"
          disabled={!key.trim() || status === "testing"}
          onClick={connect}
        >
          <Sparkles size={17} />
          {status === "testing" ? "正在测试" : "测试并连接"}
        </button>
        {key && (
          <button className="secondary" onClick={disconnect}>
            移除密钥
          </button>
        )}
      </div>
      {message && (
        <div className={`connection-message ${status}`}>{message}</div>
      )}
    </section>
  );
}

function DataSettings({
  data,
  update,
  reset,
}: {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
  reset: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          { ...data, exportedAt: new Date().toISOString() },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `学业航线备份-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function restore(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = parseAppData(JSON.parse(await f.text()));
      if (confirm("导入将覆盖当前数据，是否继续？")) update(() => parsed);
    } catch {
      alert("备份文件格式无效");
    }
  }
  return (
    <div className="settings-grid">
      <AISettings />
      <section className="panel">
        <span className="eyebrow">本地备份</span>
        <h3>导出或恢复数据</h3>
        <p>备份不包含原始文件、具体成绩或 API 密钥</p>
        <div className="button-row">
          <button className="primary" onClick={download}>
            <Download size={17} />
            导出 JSON
          </button>
          <button className="secondary" onClick={() => file.current?.click()}>
            <Upload size={17} />
            导入备份
          </button>
          <input
            ref={file}
            hidden
            type="file"
            accept=".json"
            onChange={restore}
          />
        </div>
      </section>
      <section className="panel danger-zone">
        <span className="eyebrow warn">危险操作</span>
        <h3>清空所有本地数据</h3>
        <p>该操作不可撤销，请先导出备份</p>
        <button
          className="danger-button"
          onClick={() => confirm("确定清空培养方案和所有进度吗？") && reset()}
        >
          <Trash2 size={17} />
          清空数据
        </button>
      </section>
    </div>
  );
}

function Empty({ text, success = false }: { text: string; success?: boolean }) {
  return (
    <div className={success ? "empty success" : "empty"}>
      {success ? <Check /> : <BookOpen />}
      <span>{text}</span>
    </div>
  );
}
