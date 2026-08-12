"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, FileCheck2, Link2, X } from "lucide-react";
import { normalizeCourseName } from "@/lib/calculations";
import type { AppData, Course, Curriculum } from "@/lib/types";
import { sortCategories } from "@/lib/category-order";

export type TranscriptRecord = {
  name: string;
  code?: string | null;
  credits: number;
  categoryId?: string | null;
  status: "passed" | "failed";
};

export type ParseReview =
  | { type: "curriculum"; curriculum: Curriculum; warnings: string[] }
  | { type: "transcript"; records: TranscriptRecord[]; warnings: string[] };

type Props = {
  review: ParseReview;
  data: AppData;
  onCancel: () => void;
  onConfirm: (curriculum: Curriculum) => void;
};

function mapCategory(raw: string | null | undefined, data: AppData) {
  if (!raw || !data.curriculum) return undefined;
  const normalized = normalizeCourseName(raw);
  return data.curriculum.categories.find(
    (category) =>
      category.id === raw || normalizeCourseName(category.name) === normalized,
  )?.id;
}

function findExact(record: TranscriptRecord, data: AppData) {
  const categoryId = mapCategory(record.categoryId, data);
  if (!categoryId) return undefined;
  return data.curriculum?.courses.find(
    (course) =>
      normalizeCourseName(course.name) === normalizeCourseName(record.name) &&
      course.categoryId === categoryId &&
      course.credits === record.credits,
  );
}

function recommendedIds(record: TranscriptRecord, data: AppData) {
  const name = normalizeCourseName(record.name);
  return new Set(
    (data.curriculum?.courses || [])
      .filter((course) => {
        const candidate = normalizeCourseName(course.name);
        return (
          candidate === name ||
          candidate.includes(name) ||
          name.includes(candidate)
        );
      })
      .map((course) => course.id),
  );
}

export function ParseReviewDialog({
  review,
  data,
  onCancel,
  onConfirm,
}: Props) {
  if (review.type === "curriculum")
    return (
      <CurriculumReview
        review={review}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );
  return (
    <TranscriptReview
      review={review}
      data={data}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

function CurriculumReview({
  review,
  onCancel,
  onConfirm,
}: {
  review: Extract<ParseReview, { type: "curriculum" }>;
  onCancel: () => void;
  onConfirm: (curriculum: Curriculum) => void;
}) {
  const [draft, setDraft] = useState<Curriculum>({
    ...review.curriculum,
    categories: sortCategories(review.curriculum.categories),
    confirmed: false,
  });
  const [step, setStep] = useState<"categories" | "courses">("categories");
  const categoryCreditTotal = draft.categories.reduce(
    (total, category) => total + (Number(category.requiredCredits) || 0),
    0,
  );
  const invalidCategories = draft.categories.filter(
    (category) =>
      !category.name.trim() ||
      !Number.isFinite(category.requiredCredits) ||
      category.requiredCredits <= 0,
  );
  const invalidCourses = draft.courses.filter(
    (course) =>
      !course.name.trim() ||
      !Number.isFinite(course.credits) ||
      course.credits <= 0,
  );
  const updateCourse = (id: string, patch: Partial<Course>) =>
    setDraft((current) => ({
      ...current,
      courses: current.courses.map((course) =>
        course.id === id ? { ...course, ...patch } : course,
      ),
    }));
  const updateCategory = (
    id: string,
    patch: Partial<Curriculum["categories"][number]>,
  ) =>
    setDraft((current) => ({
      ...current,
      categories: current.categories.map((category) =>
        category.id === id ? { ...category, ...patch } : category,
      ),
    }));
  return (
    <div className="review-backdrop">
      <section className="review-dialog curriculum-review">
        <ReviewHeader
          title="确认培养方案解析结果"
          subtitle={`识别 ${draft.categories.length} 个类别、${draft.courses.length} 门课程`}
          onCancel={onCancel}
        />
        <div className="review-summary">
          <label>
            方案名称
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            毕业总学分
            <input
              type="number"
              value={categoryCreditTotal}
              readOnly
              title="由所有课程类别最低学分自动相加"
            />
            <small className="auto-total-note">自动合计课程类别学分</small>
          </label>
        </div>
        {!!review.warnings.length && (
          <div className="review-warnings">
            <AlertTriangle size={17} />
            <span>{review.warnings.join("；")}</span>
          </div>
        )}
        <div className="review-steps">
          <span className={step === "categories" ? "active" : "done"}>
            <i>1</i>确认课程类别
          </span>
          <b>→</b>
          <span className={step === "courses" ? "active" : ""}>
            <i>2</i>校对具体课程
          </span>
        </div>
        <div
          className={
            step === "categories"
              ? "category-review"
              : "category-review hidden-step"
          }
        >
          <div className="category-review-head">
            <div>
              <span className="eyebrow">课程类别</span>
              <b>先确认类别与最低学分，再校对具体课程</b>
            </div>
            <button
              className="secondary"
              onClick={() =>
                setDraft({
                  ...draft,
                  categories: [
                    ...draft.categories,
                    {
                      id: crypto.randomUUID(),
                      name: "新课程类别",
                      requiredCredits: 0,
                    },
                  ],
                })
              }
            >
              ＋ 添加类别
            </button>
          </div>
          <div className="category-chips">
            {draft.categories.map((category) => (
              <div key={category.id}>
                <input
                  value={category.name}
                  onChange={(event) =>
                    updateCategory(category.id, { name: event.target.value })
                  }
                />
                <label>
                  <input
                    type="number"
                    value={
                      Number.isFinite(category.requiredCredits) &&
                      category.requiredCredits > 0
                        ? category.requiredCredits
                        : ""
                    }
                    onChange={(event) =>
                      updateCategory(category.id, {
                        requiredCredits:
                          event.target.value === ""
                            ? Number.NaN
                            : Number(event.target.value),
                      })
                    }
                  />
                  <span>学分</span>
                </label>
              </div>
            ))}
          </div>
        </div>
        <div
          className={
            step === "courses"
              ? "review-table-wrap"
              : "review-table-wrap hidden-step"
          }
        >
          <div className="course-review-heading">
            <div>
              <span className="eyebrow">具体课程</span>
              <b>共 {draft.courses.length} 门，请逐项确认识别结果</b>
            </div>
            <span>课程类别已确认 · 合计 {categoryCreditTotal} 学分</span>
          </div>
          <table className="review-table">
            <thead>
              <tr>
                <th>课程名称</th>
                <th>代码</th>
                <th>类别</th>
                <th>性质</th>
                <th>学分</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {draft.courses.map((course) => (
                <tr key={course.id}>
                  <td>
                    <input
                      value={course.name}
                      onChange={(e) =>
                        updateCourse(course.id, { name: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <input
                      value={course.code || ""}
                      onChange={(e) =>
                        updateCourse(course.id, { code: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <select
                      value={course.categoryId}
                      onChange={(e) =>
                        updateCourse(course.id, { categoryId: e.target.value })
                      }
                    >
                      {draft.categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={course.nature}
                      onChange={(e) =>
                        updateCourse(course.id, {
                          nature: e.target.value as Course["nature"],
                        })
                      }
                    >
                      <option value="required">必修</option>
                      <option value="elective">选修</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="number"
                      value={
                        Number.isFinite(course.credits) && course.credits > 0
                          ? course.credits
                          : ""
                      }
                      onChange={(e) =>
                        updateCourse(course.id, {
                          credits:
                            e.target.value === ""
                              ? Number.NaN
                              : Number(e.target.value),
                        })
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="icon-btn danger"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          courses: draft.courses.filter(
                            (item) => item.id !== course.id,
                          ),
                        })
                      }
                    >
                      <X size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ReviewFooter
          pending={0}
          disabledReason={
            step === "categories"
              ? invalidCategories.length > 0
                ? `请填写所有课程类别名称和学分（尚有 ${invalidCategories.length} 项）`
                : undefined
              : invalidCourses.length > 0
                ? `请填写所有课程名称和学分（尚有 ${invalidCourses.length} 门）`
                : draft.courses.length === 0
                ? "未识别到任何具体课程，不能确认；请返回修改或重新解析"
                : undefined
          }
          cancelLabel={step === "categories" ? "取消导入" : "返回修改类别"}
          confirmLabel={
            step === "categories"
              ? "确认类别，查看具体课程"
              : "确认课程并写入进度"
          }
          onCancel={
            step === "categories" ? onCancel : () => setStep("categories")
          }
          onConfirm={
            step === "categories"
              ? () => setStep("courses")
              : () =>
                  onConfirm({
                    ...draft,
                    requiredTotalCredits: categoryCreditTotal,
                    confirmed: true,
                    warnings: review.warnings,
                  })
          }
        />
      </section>
    </div>
  );
}

function TranscriptReview({
  review,
  data,
  onCancel,
  onConfirm,
}: {
  review: Extract<ParseReview, { type: "transcript" }>;
  data: AppData;
  onCancel: () => void;
  onConfirm: (curriculum: Curriculum) => void;
}) {
  const [records, setRecords] = useState<TranscriptRecord[]>(review.records);
  const initial = useMemo(
    () =>
      Object.fromEntries(
        records.map((record, index) => [
          index,
          findExact(record, data)?.id || "",
        ]),
      ),
    [records, data],
  );
  const [choices, setChoices] = useState<Record<number, string>>(initial);
  const pending = records.filter((_, index) => !choices[index]).length;
  const invalidCredits = records.filter(
    (record) => !Number.isFinite(record.credits) || record.credits <= 0,
  ).length;
  const exactCount = records.filter(
    (record) => !!findExact(record, data),
  ).length;
  const orderedCategories = sortCategories(data.curriculum?.categories || []);
  const categoryIndexes = new Map(
    orderedCategories.map((category, index) => [category.id, index]),
  );

  function updateRecord(index: number, patch: Partial<TranscriptRecord>) {
    const next = records.map((record, current) =>
      current === index ? { ...record, ...patch } : record,
    );
    setRecords(next);
    setChoices((current) => ({
      ...current,
      [index]: findExact(next[index], data)?.id || "",
    }));
  }

  function apply() {
    if (!data.curriculum) return;
    let courses = [...data.curriculum.courses];
    records.forEach((record, index) => {
      const choice = choices[index];
      if (choice === "ignore" || !choice) return;
      if (choice.startsWith("custom:")) {
        courses.push({
          id: crypto.randomUUID(),
          code: record.code || undefined,
          name: record.name,
          credits: record.credits,
          transcriptCredits: record.credits,
          categoryId: choice.slice(7),
          nature: "elective",
          status: record.status,
          custom: true,
          countTowardDegree: true,
          source: "transcript",
        });
        return;
      }
      courses = courses.map((course) =>
        course.id === choice
          ? {
              ...course,
              status: record.status,
              transcriptCredits: record.credits,
              source: "transcript" as const,
            }
          : course,
      );
    });
    onConfirm({ ...data.curriculum, courses });
  }

  return (
    <div className="review-backdrop">
      <section className="review-dialog transcript-review">
        <ReviewHeader
          title="确认成绩单匹配结果"
          subtitle={`识别 ${records.length} 条记录，严格匹配 ${exactCount} 门`}
          onCancel={onCancel}
        />
        <div className="review-legend">
          <span>
            <i className="legend-dot exact" />
            自动匹配
          </span>
          <span>
            <i className="legend-dot pending" />
            需要选择
          </span>
          <span>确认后才会写入学分进度</span>
        </div>
        {!!review.warnings.length && (
          <div className="review-warnings">
            <AlertTriangle size={17} />
            <span>{review.warnings.join("；")}</span>
          </div>
        )}
        <div className="review-table-wrap">
          <table className="review-table">
            <thead>
              <tr>
                <th>成绩单课程</th>
                <th>识别类别</th>
                <th>学分</th>
                <th>结果</th>
                <th>匹配到培养方案</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => {
                const exact = findExact(record, data);
                const recommended = recommendedIds(record, data);
                const orderedCourses = [
                  ...(data.curriculum?.courses || []),
                ].sort(
                  (a, b) =>
                    Number(recommended.has(b.id)) -
                      Number(recommended.has(a.id)) ||
                    (categoryIndexes.get(a.categoryId) ?? 999) -
                      (categoryIndexes.get(b.categoryId) ?? 999) ||
                    a.name.localeCompare(b.name, "zh-CN"),
                );
                return (
                  <tr
                    key={index}
                    className={
                      exact ? "exact-row" : !choices[index] ? "pending-row" : ""
                    }
                  >
                    <td>
                      <input
                        className="record-input course-name-input"
                        value={record.name}
                        onChange={(event) =>
                          updateRecord(index, { name: event.target.value })
                        }
                      />
                      {record.code &&
                        record.code.trim().toLowerCase() !== "null" && (
                          <small>{record.code}</small>
                        )}
                    </td>
                    <td>
                      {record.categoryId ? (
                        <div className="recognized-category">
                          <b>
                            {data.curriculum?.categories.find(
                              (category) =>
                                category.id ===
                                mapCategory(record.categoryId, data),
                            )?.name || record.categoryId}
                          </b>
                          <small>
                            {mapCategory(record.categoryId, data)
                              ? "已自动映射培养方案类别"
                              : "成绩单原始类别"}
                          </small>
                        </div>
                      ) : (
                        <span className="unrecognized-category">未识别</span>
                      )}
                    </td>
                    <td>
                      <input
                        className="record-input credit-input"
                        type="number"
                        min="0"
                        step="0.5"
                        value={
                          Number.isFinite(record.credits) && record.credits > 0
                            ? record.credits
                            : ""
                        }
                        onChange={(event) =>
                          updateRecord(index, {
                            credits:
                              event.target.value === ""
                                ? Number.NaN
                                : Number(event.target.value),
                          })
                        }
                      />
                    </td>
                    <td>
                      <select
                        className={`record-input result-input ${record.status}`}
                        value={record.status}
                        onChange={(event) =>
                          updateRecord(index, {
                            status: event.target.value as "passed" | "failed",
                          })
                        }
                      >
                        <option value="passed">已通过</option>
                        <option value="failed">未通过</option>
                      </select>
                    </td>
                    <td>
                      <select
                        value={choices[index] || ""}
                        onChange={(e) =>
                          setChoices({ ...choices, [index]: e.target.value })
                        }
                      >
                        <option value="">请选择处理方式…</option>
                        <optgroup label="培养方案已有课程">
                          {orderedCourses.map((course) => (
                            <option key={course.id} value={course.id}>
                              {recommended.has(course.id) ? "★ 推荐 · " : ""}
                              {course.name} · {course.credits} 学分 ·{" "}
                              {
                                data.curriculum?.categories.find(
                                  (item) => item.id === course.categoryId,
                                )?.name
                              }
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="作为自定义课程计入">
                          {orderedCategories.map((category) => (
                            <option
                              key={`custom:${category.id}`}
                              value={`custom:${category.id}`}
                            >
                              ＋ {category.name}
                            </option>
                          ))}
                        </optgroup>
                        <option value="ignore">忽略这条记录</option>
                      </select>
                      {exact && (
                        <span className="exact-note">
                          <Check size={13} />
                          三项一致，已自动匹配
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ReviewFooter
          pending={pending}
          disabledReason={
            invalidCredits > 0
              ? `请填写所有成绩单课程的学分（尚有 ${invalidCredits} 门）`
              : undefined
          }
          onCancel={onCancel}
          onConfirm={apply}
        />
      </section>
    </div>
  );
}

function ReviewHeader({
  title,
  subtitle,
  onCancel,
}: {
  title: string;
  subtitle: string;
  onCancel: () => void;
}) {
  return (
    <header className="review-header">
      <div className="review-title-icon">
        <FileCheck2 />
      </div>
      <div>
        <span className="eyebrow">AI 解析校对</span>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <button className="icon-btn" onClick={onCancel}>
        <X />
      </button>
    </header>
  );
}

function ReviewFooter({
  pending,
  disabledReason,
  cancelLabel = "取消导入",
  confirmLabel = "确认并写入进度",
  onCancel,
  onConfirm,
}: {
  pending: number;
  disabledReason?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <footer className="review-footer">
      <div>
        {disabledReason ? (
          <>
            <AlertTriangle size={16} />
            <span>{disabledReason}</span>
          </>
        ) : pending > 0 ? (
          <>
            <AlertTriangle size={16} />
            <span>还有 {pending} 条记录未处理</span>
          </>
        ) : (
          <>
            <Link2 size={16} />
            <span>所有记录已就绪</span>
          </>
        )}
      </div>
      <button className="secondary" onClick={onCancel}>
        {cancelLabel}
      </button>
      <button
        className="primary"
        disabled={pending > 0 || !!disabledReason}
        onClick={onConfirm}
      >
        <Check size={17} />
        {confirmLabel}
      </button>
    </footer>
  );
}
