"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  FileCheck2,
  Link2,
  X,
} from "lucide-react";
import { normalizeCourseName } from "@/lib/calculations";
import type { AppData, Course, Curriculum } from "@/lib/types";
import { sortCategories } from "@/lib/category-order";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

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
  const dialogRef = useDialogA11y(onCancel);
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
      category.requiredCredits < 0,
  );
  const invalidCourses = draft.courses.filter(
    (course) =>
      !course.name.trim() ||
      !Number.isFinite(course.credits) ||
      course.credits < 0,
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
    <div className="review-backdrop" onMouseDown={onCancel}>
      <section
        ref={dialogRef}
        className="review-dialog curriculum-review"
        role="dialog"
        aria-modal="true"
        aria-label="确认培养方案解析结果"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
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
                    className={
                      !Number.isFinite(category.requiredCredits)
                        ? "invalid-number"
                        : ""
                    }
                    aria-invalid={!Number.isFinite(category.requiredCredits)}
                    value={
                      Number.isFinite(category.requiredCredits)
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
                  <td data-label="课程名称">
                    <input
                      value={course.name}
                      onChange={(e) =>
                        updateCourse(course.id, { name: e.target.value })
                      }
                    />
                  </td>
                  <td data-label="代码">
                    <input
                      value={course.code || ""}
                      onChange={(e) =>
                        updateCourse(course.id, { code: e.target.value })
                      }
                    />
                  </td>
                  <td data-label="类别">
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
                  <td data-label="性质">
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
                  <td data-label="学分">
                    <input
                      type="number"
                      className={
                        !Number.isFinite(course.credits) ? "invalid-number" : ""
                      }
                      aria-invalid={!Number.isFinite(course.credits)}
                      value={
                        Number.isFinite(course.credits) ? course.credits : ""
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
                  <td data-label="操作">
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
  const dialogRef = useDialogA11y(onCancel);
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
  const [choicePickerIndex, setChoicePickerIndex] = useState<number | null>(
    null,
  );
  const pending = records.filter((_, index) => !choices[index]).length;
  const invalidCredits = records.filter(
    (record) => !Number.isFinite(record.credits) || record.credits < 0,
  ).length;
  const exactCount = records.filter(
    (record) => !!findExact(record, data),
  ).length;
  const orderedCategories = sortCategories(data.curriculum?.categories || []);
  const categoryIndexes = new Map(
    orderedCategories.map((category, index) => [category.id, index]),
  );
  const pickerRecord =
    choicePickerIndex === null ? undefined : records[choicePickerIndex];
  const pickerRecommended = pickerRecord
    ? recommendedIds(pickerRecord, data)
    : new Set<string>();
  const pickerCourses = [...(data.curriculum?.courses || [])].sort(
    (a, b) =>
      Number(pickerRecommended.has(b.id)) -
        Number(pickerRecommended.has(a.id)) ||
      (categoryIndexes.get(a.categoryId) ?? 999) -
        (categoryIndexes.get(b.categoryId) ?? 999) ||
      a.name.localeCompare(b.name, "zh-CN"),
  );

  function choiceLabel(choice: string) {
    if (!choice) return "请选择处理方式…";
    if (choice === "ignore") return "忽略这条记录";
    if (choice.startsWith("custom:")) {
      const category = orderedCategories.find(
        (item) => item.id === choice.slice(7),
      );
      return category ? `作为自定义课程计入 · ${category.name}` : "自定义课程";
    }
    const course = data.curriculum?.courses.find((item) => item.id === choice);
    return course ? `匹配 · ${course.name}` : "请选择处理方式…";
  }

  function selectChoice(choice: string) {
    if (choicePickerIndex === null) return;
    setChoices((current) => ({
      ...current,
      [choicePickerIndex]: choice,
    }));
    setChoicePickerIndex(null);
  }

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
    <div className="review-backdrop" onMouseDown={onCancel}>
      <section
        ref={dialogRef}
        className="review-dialog transcript-review"
        role="dialog"
        aria-modal="true"
        aria-label="确认成绩单匹配结果"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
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
                return (
                  <tr
                    key={index}
                    className={
                      exact ? "exact-row" : !choices[index] ? "pending-row" : ""
                    }
                  >
                    <td data-label="成绩单课程">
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
                    <td data-label="识别类别">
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
                    <td data-label="学分">
                      <input
                        className={`record-input credit-input ${!Number.isFinite(record.credits) ? "invalid-number" : ""}`}
                        aria-invalid={!Number.isFinite(record.credits)}
                        type="number"
                        min="0"
                        step="0.5"
                        value={
                          Number.isFinite(record.credits) ? record.credits : ""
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
                    <td data-label="结果">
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
                    <td data-label="匹配到培养方案">
                      <button
                        type="button"
                        className={`match-choice-trigger ${choices[index] ? "selected" : ""}`}
                        onClick={() => setChoicePickerIndex(index)}
                      >
                        <span>{choiceLabel(choices[index] || "")}</span>
                        <ChevronDown size={16} />
                      </button>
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
        {choicePickerIndex !== null && pickerRecord && (
          <div
            className="match-picker-backdrop"
            onClick={() => setChoicePickerIndex(null)}
          >
            <section
              className="match-picker-panel"
              onClick={(event) => event.stopPropagation()}
            >
              <header>
                <div>
                  <small>为成绩单课程选择处理方式</small>
                  <h3>{pickerRecord.name}</h3>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={() => setChoicePickerIndex(null)}
                >
                  <X size={20} />
                </button>
              </header>
              <div className="match-picker-scroll">
                <p className="match-picker-section-title">培养方案已有课程</p>
                <div className="match-picker-options">
                  {pickerCourses.map((course) => {
                    const category = data.curriculum?.categories.find(
                      (item) => item.id === course.categoryId,
                    );
                    const recommended = pickerRecommended.has(course.id);
                    return (
                      <button
                        type="button"
                        key={course.id}
                        className={`${recommended ? "recommended" : ""} ${choices[choicePickerIndex] === course.id ? "active" : ""}`}
                        onClick={() => selectChoice(course.id)}
                      >
                        <span>
                          {recommended && <strong>★ 推荐匹配</strong>}
                          <b>{course.name}</b>
                          <small>
                            {course.credits} 学分 · {category?.name || "未分类"}
                          </small>
                        </span>
                        {choices[choicePickerIndex] === course.id && (
                          <Check size={18} />
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="match-picker-section-title">作为自定义课程计入</p>
                <div className="match-picker-options compact">
                  {orderedCategories.map((category) => (
                    <button
                      type="button"
                      key={`custom:${category.id}`}
                      className={
                        choices[choicePickerIndex] === `custom:${category.id}`
                          ? "active"
                          : ""
                      }
                      onClick={() => selectChoice(`custom:${category.id}`)}
                    >
                      <span>
                        <b>＋ {category.name}</b>
                        <small>按成绩单学分新建课程</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <footer>
                <button type="button" onClick={() => selectChoice("ignore")}>
                  忽略这条记录
                </button>
              </footer>
            </section>
          </div>
        )}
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
