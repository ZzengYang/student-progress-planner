"use client";

import { ChangeEvent, Fragment, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import {
  calculateComposite,
  calculateCoreScore,
  coreSelectionSignature,
  courseHasRequiredData,
  numericFinalGrade,
  sortCoursesAfterGeneration,
} from "@/lib/recommendation";
import { readJsonResponse } from "@/lib/api-response";
import type {
  AppData,
  RecommendationCourse,
  RecommendationMetric,
  RecommendationMethod,
} from "@/lib/types";

type View = "core" | "composite";

export function RecommendationCalculator({
  data,
  update,
}: {
  data: AppData;
  update: (fn: (data: AppData) => AppData) => void;
}) {
  const [view, setView] = useState<View>("core");
  const recommendation = data.recommendation;
  const officialCoreResult = recommendation.generatedCore || {
    score: 0,
    selectedCount: 0,
    credits: 0,
    weightedTotal: 0,
  };

  function updateRecommendation(patch: Partial<AppData["recommendation"]>) {
    update((current) => ({
      ...current,
      recommendation: { ...current.recommendation, ...patch },
    }));
  }

  function syncCoreMetric(score: number) {
    update((current) => ({
      ...current,
      recommendation: {
        ...current.recommendation,
        metrics: current.recommendation.metrics.map((metric) =>
          metric.coreSource && !metric.manualOverride
            ? { ...metric, score }
            : metric,
        ),
      },
    }));
  }

  return (
    <>
      <div className="recommendation-subnav">
        <button
          className={view === "core" ? "active" : ""}
          onClick={() => setView("core")}
        >
          核心课成绩计算
        </button>
        <button
          className={view === "composite" ? "active" : ""}
          onClick={() => setView("composite")}
        >
          推免综测成绩计算
        </button>
      </div>
      {view === "core" ? (
        <CoreScorePanel
          data={data}
          result={officialCoreResult}
          updateRecommendation={updateRecommendation}
          syncCoreMetric={syncCoreMetric}
        />
      ) : (
        <CompositePanel
          method={recommendation.method}
          coreScore={officialCoreResult.score}
          metrics={recommendation.metrics}
          updateMetrics={(metrics) => updateRecommendation({ metrics })}
        />
      )}
    </>
  );
}

function CoreScorePanel({
  data,
  result,
  updateRecommendation,
  syncCoreMetric,
}: {
  data: AppData;
  result: Pick<
    ReturnType<typeof calculateCoreScore>,
    "score" | "selectedCount" | "credits" | "weightedTotal"
  >;
  updateRecommendation: (patch: Partial<AppData["recommendation"]>) => void;
  syncCoreMetric: (score: number) => void;
}) {
  const { method, courses } = data.recommendation;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(!data.recommendation.generatedCore);
  const input = useRef<HTMLInputElement>(null);
  const categories = Array.from(
    new Set(courses.map((course) => course.category).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "zh-CN"));

  function setCourses(next: RecommendationCourse[]) {
    updateRecommendation({ courses: next });
  }

  function patchCourse(id: string, patch: Partial<RecommendationCourse>) {
    setCourses(
      courses.map((course) =>
        course.id === id ? { ...course, ...patch } : course,
      ),
    );
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      data.recommendation.generatedCore &&
      !confirm(
        "重新上传会替换当前课程识别结果，但不会立即覆盖已生成的核心课成绩确认继续吗？",
      )
    ) {
      event.target.value = "";
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("type", "recommendation-transcript");
      const provider = sessionStorage.getItem("ai-provider") || "openai";
      const key =
        sessionStorage.getItem("ai-api-key") ||
        sessionStorage.getItem("openai-api-key") ||
        "";
      const model =
        sessionStorage.getItem("ai-model") ||
        sessionStorage.getItem("openai-model") ||
        "gpt-4.1-mini";
      const response = await fetch("/api/parse", {
        method: "POST",
        body: form,
        headers: {
          ...(key ? { "x-openai-key": key } : {}),
          "x-openai-model": model,
          "x-ai-provider": provider,
        },
      });
      const parsed = await readJsonResponse(response);
      if (!response.ok) throw new Error(parsed.error || "解析失败");
      if (!parsed.records)
        throw new Error(parsed.message || "AI 未返回课程信息");
      const next: RecommendationCourse[] = parsed.records.map(
        (record: {
          name: string;
          category?: string | null;
          credits: number;
          finalGrade?: string | null;
          gradePointTotal?: number | null;
        }) => ({
          id: crypto.randomUUID(),
          name: record.name,
          category: record.category || "未识别",
          credits: record.credits,
          finalGrade: record.finalGrade || "",
          gradePointTotal: record.gradePointTotal ?? undefined,
          included: false,
          confirmed: false,
        }),
      );
      setCourses(next);
      setEditing(true);
      setMessage(`已识别 ${next.length} 门课程，请逐项确认后选择计入范围`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "解析失败");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  function changeMethod(next: RecommendationMethod) {
    updateRecommendation({ method: next });
  }

  const generated = data.recommendation.generatedCore;
  const calculationMethod = method ?? generated?.method ?? null;
  const currentSignature = calculationMethod
    ? coreSelectionSignature(courses, calculationMethod)
    : "";
  const hasChanges = !generated || generated.signature !== currentSignature;
  const selectedCount = courses.filter((course) => course.included).length;
  const selectedCredits = courses
    .filter((course) => course.included)
    .reduce((sum, course) => sum + course.credits, 0);
  const canGenerate =
    method !== null &&
    selectedCount > 0 &&
    selectedCredits > 0 &&
    courses
      .filter((course) => course.included)
      .every((course) => courseHasRequiredData(course, method));
  const invalidSelected = courses.filter(
    (course) =>
      course.included && (!method || !courseHasRequiredData(course, method)),
  );
  const displayedCourses = generated
    ? [
        ...courses.filter((course) => course.included),
        ...courses.filter(
          (course) =>
            !course.included &&
            !!calculationMethod &&
            courseHasRequiredData(course, calculationMethod),
        ),
        ...courses.filter(
          (course) =>
            !course.included &&
            (!calculationMethod ||
              !courseHasRequiredData(course, calculationMethod)),
        ),
      ]
    : courses;

  return (
    <div className="recommendation-page">
      <section className="recommendation-hero">
        <div>
          <span className="eyebrow">推免核心绩</span>
          <h2>核心课成绩计算</h2>
          <p>成绩单数据独立保存，不影响毕业进度与课程管理</p>
        </div>
        <div className="score-result">
          <span>
            {generated
              ? generated.method === "gpa"
                ? "平均 GPA"
                : "平均课程成绩"
              : "尚未生成核心课成绩"}
          </span>
          <b>
            {generated
              ? result.score.toFixed(generated.method === "gpa" ? 4 : 2)
              : "—"}
          </b>
          <small>
            {result.selectedCount} 门 · {result.credits} 学分
          </small>
        </div>
      </section>

      <section className="recommendation-controls">
        <div className="method-switch">
          <span>成绩计算方式</span>
          <button
            className={method === "gpa" ? "active" : ""}
            disabled={!editing}
            onClick={() => changeMethod("gpa")}
          >
            平均学分绩点 GPA
          </button>
          <button
            className={method === "percentage" ? "active" : ""}
            disabled={!editing}
            onClick={() => changeMethod("percentage")}
          >
            百分制加权平均
          </button>
        </div>
        {!method && (
          <span className="method-required">请先选择一种成绩计算方式</span>
        )}
        <input ref={input} hidden type="file" accept=".pdf" onChange={upload} />
        <button
          className="primary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? (
            <RotateCcw className="spin" size={17} />
          ) : (
            <Upload size={17} />
          )}
          {busy
            ? "正在识别"
            : courses.length
              ? "重新上传成绩单"
              : "上传成绩单 PDF"}
        </button>
        {generated && (
          <button
            className="secondary recommendation-edit-toggle"
            disabled={editing}
            onClick={() => setEditing(true)}
          >
            {editing ? <Check size={17} /> : <Pencil size={17} />}
            {editing ? "编辑中，重新计算后锁定" : "编辑课程信息"}
          </button>
        )}
      </section>

      {message && <div className="recommendation-message">{message}</div>}
      {generated && hasChanges && (
        <div className="recommendation-warning">
          <AlertTriangle size={17} />
          <span>课程选择或计算数据已变化，请重新生成核心课成绩</span>
        </div>
      )}
      {!!categories.length && (
        <div className="category-selectors">
          <span>按类别批量选择：</span>
          {categories.map((category) => {
            const selectable = courses.filter(
              (course) =>
                course.category === category &&
                !!method &&
                courseHasRequiredData(course, method),
            );
            const allSelected =
              selectable.length > 0 &&
              selectable.every((course) => course.included);
            return (
              <button
                key={category}
                className={allSelected ? "selected" : ""}
                disabled={!editing || !method}
                onClick={() =>
                  setCourses(
                    courses.map((course) =>
                      course.category === category &&
                      !!method &&
                      courseHasRequiredData(course, method)
                        ? { ...course, included: !allSelected }
                        : course,
                    ),
                  )
                }
              >
                {category}
              </button>
            );
          })}
        </div>
      )}

      <section className="table-card recommendation-table">
        <table>
          <thead>
            <tr>
              <th>计入</th>
              <th>课程名称</th>
              <th>课程类别</th>
              <th>学分</th>
              <th>最终成绩</th>
              <th>学分绩点</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {displayedCourses.map((course, index) => {
              const hasRequiredData = calculationMethod
                ? courseHasRequiredData(course, calculationMethod)
                : false;
              const isPassOnly =
                numericFinalGrade(course.finalGrade) === undefined;
              const group = course.included ? 0 : hasRequiredData ? 1 : 2;
              const previous = displayedCourses[index - 1];
              const previousGroup = previous
                ? previous.included
                  ? 0
                  : calculationMethod &&
                      courseHasRequiredData(previous, calculationMethod)
                    ? 1
                    : 2
                : -1;
              const groupLabels = [
                `已计入核心绩（${courses.filter((item) => item.included).length} 门）`,
                `未计入但可计算（${courses.filter((item) => !item.included && !!calculationMethod && courseHasRequiredData(item, calculationMethod)).length} 门）`,
                `暂不可计算（${courses.filter((item) => !item.included && (!calculationMethod || !courseHasRequiredData(item, calculationMethod))).length} 门）`,
              ];
              return (
                <Fragment key={course.id}>
                  {generated && group !== previousGroup && (
                    <tr className={`recommendation-group group-${group}`}>
                      <td className="mobile-card-group" colSpan={7}>
                        {groupLabels[group]}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td data-label="计入">
                      <input
                        type="checkbox"
                        checked={course.included}
                        disabled={!editing || !method}
                        title={
                          isPassOnly
                            ? "等级制或合格制课程需二次确认并人工换算后才能计算"
                            : !hasRequiredData
                              ? "请先补全当前计算方式需要的数据"
                              : !course.confirmed
                                ? "已选择；确认无误后才会进入计算"
                                : ""
                        }
                        onChange={(event) => {
                          const included = event.target.checked;
                          if (
                            included &&
                            isPassOnly &&
                            !confirm(
                              `“${course.name}”是等级制或合格制课程，未人工换算时不会参与计算\n\n仍要计入吗？确认后请将最终成绩改为数字，并补全当前计算方式所需数据`,
                            )
                          ) {
                            return;
                          }
                          patchCourse(course.id, { included });
                          if (included && isPassOnly) {
                            setMessage(
                              `已勾选“${course.name}”，请先将最终成绩人工换算为数字，否则无法提交计算`,
                            );
                          }
                        }}
                      />
                    </td>
                    <td data-label="课程名称">
                      <input
                        disabled={!editing}
                        value={course.name}
                        onChange={(event) =>
                          patchCourse(course.id, {
                            name: event.target.value,
                            confirmed: false,
                          })
                        }
                      />
                    </td>
                    <td data-label="课程类别">
                      <input
                        disabled={!editing}
                        value={course.category}
                        onChange={(event) =>
                          patchCourse(course.id, {
                            category: event.target.value,
                            confirmed: false,
                          })
                        }
                      />
                    </td>
                    <td data-label="学分">
                      <input
                        type="number"
                        className={
                          !Number.isFinite(course.credits)
                            ? "invalid-number"
                            : ""
                        }
                        aria-invalid={!Number.isFinite(course.credits)}
                        disabled={!editing}
                        min="0"
                        step="0.5"
                        value={
                          Number.isFinite(course.credits) ? course.credits : ""
                        }
                        onChange={(event) =>
                          patchCourse(course.id, {
                            credits:
                              event.target.value === ""
                                ? Number.NaN
                                : Number(event.target.value),
                            confirmed: false,
                          })
                        }
                      />
                    </td>
                    <td data-label="最终成绩">
                      <input
                        disabled={!editing}
                        value={course.finalGrade}
                        onChange={(event) =>
                          patchCourse(course.id, {
                            finalGrade: event.target.value,
                            confirmed: false,
                          })
                        }
                      />
                      {isPassOnly && course.finalGrade && (
                        <small>等级/合格制需人工换算；未换算不参与计算</small>
                      )}
                    </td>
                    <td data-label="学分绩点">
                      <input
                        type="number"
                        disabled={!editing}
                        min="0"
                        step="0.01"
                        value={course.gradePointTotal ?? ""}
                        onChange={(event) =>
                          patchCourse(course.id, {
                            gradePointTotal:
                              event.target.value === ""
                                ? undefined
                                : Number(event.target.value),
                            confirmed: false,
                          })
                        }
                      />
                      {course.gradePointTotal !== undefined &&
                        course.credits > 0 && (
                          <small>
                            单科绩点{" "}
                            {(course.gradePointTotal / course.credits).toFixed(
                              1,
                            )}
                          </small>
                        )}
                    </td>
                    <td data-label="操作">
                      <button
                        className="icon-btn danger"
                        disabled={!editing}
                        title="删除记录"
                        onClick={() =>
                          setCourses(
                            courses.filter((item) => item.id !== course.id),
                          )
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {!courses.length && (
          <div className="recommendation-empty">
            <FileText size={30} />
            <b>尚未导入推免成绩单</b>
            <span>上传 PDF 后，系统会先进入可编辑、可确认的课程清单</span>
          </div>
        )}
      </section>
      {!!courses.length && (
        <div className="recommendation-confirm-bar">
          <div>
            <b>
              {generated && !hasChanges
                ? `当前结果已生成 · ${generated.selectedCount} 门课程 · ${generated.credits} 学分`
                : `已选择 ${selectedCount} 门课程`}
            </b>
            <span>
              {generated && !hasChanges
                ? "正式核心课成绩已同步至综测"
                : generated
                  ? "检测到影响结果的变化，请重新生成后同步至综测"
                  : "点击后生成正式核心课成绩，结果将同步至综测"}
            </span>
          </div>
          <button
            className="primary"
            disabled={!method || selectedCount === 0 || !hasChanges || !editing}
            onClick={() => {
              if (!method) {
                setMessage("请先选择成绩计算方式，再开始计算");
                return;
              }
              if (!canGenerate || invalidSelected.length) {
                const unconverted = invalidSelected.filter(
                  (course) =>
                    numericFinalGrade(course.finalGrade) === undefined,
                );
                setMessage(
                  unconverted.length
                    ? `已计入课程中有 ${unconverted.length} 门等级制或合格制课程尚未人工换算，请将最终成绩改为数字后再提交`
                    : invalidSelected.length
                      ? `请补全已计入课程的学分及当前计算方式所需成绩后再提交（尚有 ${invalidSelected.length} 门）`
                      : "学分可以填写 0，但所选课程的学分合计必须大于 0 才能计算",
                );
                return;
              }
              const confirmed = courses.map((course) => ({
                ...course,
                confirmed: course.included ? true : course.confirmed,
              }));
              const nextResult = calculateCoreScore(confirmed, method);
              const sorted = sortCoursesAfterGeneration(confirmed, method);
              updateRecommendation({
                courses: sorted,
                generatedCore: {
                  signature: coreSelectionSignature(sorted, method),
                  method,
                  ...nextResult,
                  generatedAt: new Date().toISOString(),
                },
              });
              syncCoreMetric(nextResult.score);
              setEditing(false);
            }}
          >
            <Check size={17} />
            {generated && !hasChanges
              ? "当前结果已生成"
              : generated
                ? "重新生成核心课成绩"
                : "确认所选课程并开始计算"}
          </button>
        </div>
      )}
      <div className="formula-card">
        <b>当前公式</b>
        <span>
          {!method
            ? "请选择成绩计算方式后查看对应公式"
            : method === "gpa"
              ? "平均 GPA = 学分绩点之和 ÷ 所选课程学分之和"
              : "平均成绩 = Σ（课程学分 × 最终成绩）÷ 所选课程学分之和"}
        </span>
        <em>
          {generated
            ? `${result.weightedTotal.toFixed(4)} ÷ ${result.credits || 0} = ${result.score.toFixed(generated.method === "gpa" ? 4 : 2)}`
            : "尚未生成正式结果"}
        </em>
      </div>
    </div>
  );
}

function CompositePanel({
  method,
  coreScore,
  metrics,
  updateMetrics,
}: {
  method: RecommendationMethod | null;
  coreScore: number;
  metrics: RecommendationMetric[];
  updateMetrics: (metrics: RecommendationMetric[]) => void;
}) {
  const result = calculateComposite(metrics);
  function patch(id: string, changes: Partial<RecommendationMetric>) {
    updateMetrics(
      metrics.map((metric) =>
        metric.id === id ? { ...metric, ...changes } : metric,
      ),
    );
  }
  return (
    <div className="recommendation-page">
      <section className="recommendation-hero composite-hero">
        <div>
          <span className="eyebrow">
            {method === "gpa"
              ? "当前按 GPA 口径计算"
              : method === "percentage"
                ? "当前按百分制口径计算"
                : "尚未选择核心课成绩计算口径"}
          </span>
          <h2>推免综测成绩计算</h2>
          <p>请根据本校规则保持各指标量纲一致；权重合计必须等于 100%</p>
        </div>
        <div className={`score-result ${result.valid ? "" : "invalid"}`}>
          <span>推免综测成绩</span>
          <b>{result.valid ? result.score.toFixed(4) : "—"}</b>
          <small>当前权重 {result.totalWeight}%</small>
        </div>
      </section>
      {!result.valid && (
        <div className="recommendation-warning">
          <AlertTriangle size={17} />
          <span>
            {!result.complete
              ? "请填写所有指标分数和权重"
              : `权重合计必须严格等于 100%，当前为 ${result.totalWeight}%`}
          </span>
        </div>
      )}
      <section className="table-card metric-table">
        <table>
          <thead>
            <tr>
              <th>指标名称</th>
              <th>指标分数</th>
              <th>权重（%）</th>
              <th>加权得分</th>
              <th>数据来源</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => (
              <tr key={metric.id}>
                <td data-label="指标名称">
                  <input
                    value={metric.name}
                    onChange={(event) =>
                      patch(metric.id, { name: event.target.value })
                    }
                  />
                </td>
                <td data-label="指标分数">
                  <input
                    type="number"
                    step="0.01"
                    value={metric.score ?? ""}
                    className={metric.score === null ? "invalid-number" : ""}
                    aria-invalid={metric.score === null}
                    onChange={(event) =>
                      patch(metric.id, {
                        score:
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        manualOverride: metric.coreSource
                          ? true
                          : metric.manualOverride,
                      })
                    }
                  />
                </td>
                <td data-label="权重">
                  <input
                    type="number"
                    step="0.01"
                    value={metric.weight ?? ""}
                    className={metric.weight === null ? "invalid-number" : ""}
                    aria-invalid={metric.weight === null}
                    onChange={(event) =>
                      patch(metric.id, {
                        weight:
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                      })
                    }
                  />
                </td>
                <td data-label="加权得分">
                  <b>
                    {metric.score === null || metric.weight === null
                      ? "—"
                      : ((metric.score * metric.weight) / 100).toFixed(4)}
                  </b>
                </td>
                <td data-label="数据来源">
                  {metric.coreSource ? (
                    <div className="metric-source">
                      <span>
                        {metric.manualOverride
                          ? "已手动覆盖"
                          : "自动同步核心课成绩"}
                      </span>
                      {metric.manualOverride && (
                        <button
                          onClick={() =>
                            patch(metric.id, {
                              score: coreScore,
                              manualOverride: false,
                            })
                          }
                        >
                          恢复同步
                        </button>
                      )}
                    </div>
                  ) : (
                    "人工填写"
                  )}
                </td>
                <td data-label="操作">
                  <button
                    className="icon-btn danger"
                    disabled={metric.coreSource}
                    title={
                      metric.coreSource ? "核心课指标不可删除" : "删除指标"
                    }
                    onClick={() =>
                      updateMetrics(
                        metrics.filter((item) => item.id !== metric.id),
                      )
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <button
        className="secondary add-metric"
        onClick={() =>
          updateMetrics([
            ...metrics,
            { id: crypto.randomUUID(), name: "新指标", score: 0, weight: 0 },
          ])
        }
      >
        <Plus size={16} />
        新增指标
      </button>
      <div className="formula-card">
        <b>计算明细</b>
        <span>综测成绩 = Σ（指标分数 × 指标权重）</span>
        <em>
          {metrics
            .map(
              (metric) =>
                `${metric.score ?? "未填写"}×${metric.weight ?? "未填写"}%`,
            )
            .join(" + ")}{" "}
          {result.valid ? `= ${result.score.toFixed(4)}` : ""}
        </em>
      </div>
    </div>
  );
}
