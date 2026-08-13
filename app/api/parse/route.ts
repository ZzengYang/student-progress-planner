import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { getProvider } from "@/lib/ai-providers";
import { selectCurriculumEvidence } from "@/lib/major-section";
import { cleanCurriculum } from "@/lib/curriculum-cleanup";
import { checkRateLimit, clientAddress } from "@/lib/rate-limit";
import {
  AIResultValidationError,
  validateAIParseResult,
} from "@/lib/parse-validation";
import {
  isReasonableHeader,
  rejectDisallowedOrigin,
} from "@/lib/request-security";

export const runtime = "nodejs";

// pdfjs expects these browser geometry primitives at module initialization.
// Node does not provide them, so install the native canvas equivalents before
// dynamically importing pdf-parse (required by Vercel's server runtime).
Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });

const ALLOWED_TYPES = new Set([
  "curriculum",
  "transcript",
  "recommendation-transcript",
]);
const MAX_FILE_SIZE = 12 * 1024 * 1024;
const MAX_EXTRACTED_CHARACTERS = 300_000;

async function withTimeout<T>(promise: Promise<T>, milliseconds: number) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("文件解析超时 请缩小文件后重试")),
          milliseconds,
        );
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function extractText(file: File, buffer: Buffer) {
  if (file.name.toLowerCase().endsWith(".pdf")) {
    const { PDFParse } = await import("pdf-parse");
    // In serverless bundles PDF.js cannot reliably infer the worker location
    // from its own package path. Resolve pdf-parse's bundled worker explicitly;
    // next.config.ts traces this exact file into the deployed function.
    const workerUrl = pathToFileURL(
      join(
        process.cwd(),
        "node_modules",
        "pdf-parse",
        "dist",
        "pdf-parse",
        "cjs",
        "pdf.worker.mjs",
      ),
    ).href;
    PDFParse.setWorker(workerUrl);
    const parser = new PDFParse({ data: buffer });
    try {
      return (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  }
  if (file.name.toLowerCase().endsWith(".docx"))
    return (await mammoth.extractRawText({ buffer })).value;
  throw new Error("仅支持 PDF 和 DOCX 文件");
}

function schemaFor(type: string) {
  if (type === "recommendation-transcript")
    return {
      name: "recommendation_transcript_records",
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          records: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                name: { type: "string" },
                category: { type: ["string", "null"] },
                credits: { type: "number" },
                finalGrade: { type: ["string", "null"] },
                gradePointTotal: { type: ["number", "null"] },
              },
              required: [
                "name",
                "category",
                "credits",
                "finalGrade",
                "gradePointTotal",
              ],
            },
          },
          warnings: { type: "array", items: { type: "string" } },
        },
        required: ["records", "warnings"],
      },
    };
  if (type === "transcript")
    return {
      name: "transcript_records",
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          records: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                name: { type: "string" },
                code: { type: ["string", "null"] },
                credits: { type: "number" },
                categoryId: {
                  type: ["string", "null"],
                  description: "成绩单原文中的课程类别；缺少时必须为 null",
                },
                status: { type: "string", enum: ["passed", "failed"] },
              },
              required: ["name", "code", "credits", "categoryId", "status"],
            },
          },
          warnings: { type: "array", items: { type: "string" } },
        },
        required: ["records", "warnings"],
      },
    };
  return {
    name: "curriculum",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        curriculum: {
          type: "object",
          additionalProperties: false,
          properties: {
            title: { type: "string" },
            school: { type: ["string", "null"] },
            major: { type: ["string", "null"] },
            cohort: { type: ["string", "null"] },
            requiredTotalCredits: { type: "number" },
            confirmed: { type: "boolean" },
            warnings: { type: "array", items: { type: "string" } },
            categories: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  id: { type: "string" },
                  name: { type: "string" },
                  requiredCredits: { type: "number" },
                },
                required: ["id", "name", "requiredCredits"],
              },
            },
            courses: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  id: { type: "string" },
                  code: { type: ["string", "null"] },
                  name: { type: "string" },
                  credits: { type: "number" },
                  categoryId: { type: "string" },
                  nature: { type: "string", enum: ["required", "elective"] },
                  status: { type: "string", enum: ["unstarted"] },
                  source: { type: "string", enum: ["curriculum"] },
                },
                required: [
                  "id",
                  "code",
                  "name",
                  "credits",
                  "categoryId",
                  "nature",
                  "status",
                  "source",
                ],
              },
            },
          },
          required: [
            "title",
            "school",
            "major",
            "cohort",
            "requiredTotalCredits",
            "confirmed",
            "warnings",
            "categories",
            "courses",
          ],
        },
        warnings: { type: "array", items: { type: "string" } },
      },
      required: ["curriculum", "warnings"],
    },
  };
}

export async function POST(request: Request) {
  try {
    const originError = rejectDisallowedOrigin(request);
    if (originError) return originError;
    if (!isReasonableHeader(request.headers.get("x-openai-key"), 512))
      return NextResponse.json({ error: "API Key 格式无效" }, { status: 400 });
    if (!isReasonableHeader(request.headers.get("x-openai-model"), 200))
      return NextResponse.json({ error: "模型名称格式无效" }, { status: 400 });
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > MAX_FILE_SIZE + 1024 * 1024)
      return NextResponse.json(
        { error: "上传内容不能超过 13MB" },
        { status: 413 },
      );
    const rate = await checkRateLimit(
      `parse:${clientAddress(request)}`,
      Number(process.env.PARSE_RATE_LIMIT || 12),
      60 * 60 * 1000,
    );
    if (!rate.allowed)
      return NextResponse.json(
        { error: "解析请求过于频繁，请稍后再试" },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfter) },
        },
      );
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data"))
      return NextResponse.json(
        { error: "请求格式必须为 multipart/form-data" },
        { status: 415 },
      );
    const provider = getProvider(request.headers.get("x-ai-provider"));
    const suppliedKey = request.headers.get("x-openai-key")?.trim();
    const key =
      suppliedKey ||
      (process.env.ALLOW_SERVER_AI_KEY === "true" && provider.id === "openai"
        ? process.env.OPENAI_API_KEY
        : undefined);
    if (!key)
      return NextResponse.json(
        { error: "请先在 AI 与数据中连接模型服务" },
        { status: 401 },
      );
    const keyRate = await checkRateLimit(
      `parse-key:${createHash("sha256").update(key).digest("hex")}`,
      Number(process.env.PARSE_KEY_RATE_LIMIT || 30),
      60 * 60 * 1000,
    );
    if (!keyRate.allowed)
      return NextResponse.json(
        { error: "该模型凭证的解析请求过于频繁 请稍后再试" },
        {
          status: 429,
          headers: { "Retry-After": String(keyRate.retryAfter) },
        },
      );
    const form = await request.formData();
    const file = form.get("file");
    const type = String(form.get("type") || "curriculum");
    const targetMajor = String(form.get("targetMajor") || "").trim();
    if (!ALLOWED_TYPES.has(type))
      return NextResponse.json({ error: "不支持的解析类型" }, { status: 400 });
    if (!(file instanceof File))
      return NextResponse.json({ error: "请选择文件" }, { status: 400 });
    if (file.size <= 0 || file.size > MAX_FILE_SIZE)
      return NextResponse.json({ error: "文件不能超过 12MB" }, { status: 400 });
    const extension = file.name.toLowerCase().split(".").pop();
    if (extension !== "pdf" && extension !== "docx")
      return NextResponse.json(
        { error: "仅支持 PDF 和 DOCX 文件" },
        { status: 415 },
      );
    const buffer = Buffer.from(await file.arrayBuffer());
    const isPdf = buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    const isDocx = buffer[0] === 0x50 && buffer[1] === 0x4b;
    if ((extension === "pdf" && !isPdf) || (extension === "docx" && !isDocx))
      return NextResponse.json(
        { error: "文件内容与扩展名不一致" },
        { status: 415 },
      );
    const text = (await withTimeout(extractText(file, buffer), 30_000)).trim();
    if (text.length > MAX_EXTRACTED_CHARACTERS)
      return NextResponse.json(
        { error: "文件文字过多 请拆分文件后重试" },
        { status: 413 },
      );
    if (!text)
      return NextResponse.json(
        { error: "未能从文件中提取文字；扫描型 PDF 请先进行 OCR" },
        { status: 422 },
      );
    const selected =
      type === "curriculum" && targetMajor
        ? selectCurriculumEvidence(text, targetMajor)
        : {
            text: text.slice(0, 100_000),
            found: true,
            occurrences: 0,
            outlineText: "",
            disciplineName: undefined,
            disciplineText: undefined,
          };
    if (type === "curriculum" && targetMajor && !selected.found)
      return NextResponse.json(
        {
          error: `未在文件文字中找到“${targetMajor}”请核对专业全称，或确认该 PDF 不是扫描图片`,
        },
        { status: 422 },
      );
    const outputSchema = schemaFor(type);
    const baseSystemPrompt =
      type === "recommendation-transcript"
        ? "你是中国高校推免成绩单结构化助手逐行提取课程名称、成绩单原文课程类别、学分、最终成绩和成绩单中的学分绩点总值注意：学分绩点是课程学分乘以单科绩点后的总值，不要把它误认为单科绩点最终成绩必须保留原文字符串，包括数字、A、P、合格、优秀等；缺失字段必须为 null，不得猜测或换算等级制成绩不要分析或筛选核心课程疑似重复、重修、补考、字段歧义写入 warnings"
        : type === "transcript"
          ? "你是成绩单结构化助手只提取课程、学分、成绩单原文中的课程类别和是否通过，不分析 GPA必须逐行读取成绩单的课程类别、课程性质或课程归属列：只要原文提供了类别，就必须原样写入 categoryId，不得遗漏、概括或自行改名；只有原文确实没有类别字段时 categoryId 才能为 null数字成绩默认60分及格；不明确的内容写入 warnings"
          : `你是中国高校培养方案结构化助手当前文件可能包含“学校通识方案→学科大类方案→具体专业方案”三级结构你必须合并目标专业“${targetMajor || "文档中唯一专业"}”和它所属学科大类的证据，禁止混入其他大类或专业

关键判定规则：
1. “思想政治理论课、公共外语、公共数学、数据与信息技术平台、通识课程群、公共体育、部类共同课、专业核心课、个性化选修课”等是课程类别/课程组，不是具体课程，必须放入 categories，绝不能直接作为 courses
2. 最低学分要求表只定义类别和要求学分；具体课程只能来自具有“课程名称、课程编码、学分、开课学期”等列的课程安排表
3. 专业方案若用“详见某某培养方案”引用大类课程，必须从提供的学科大类区段找到具体课程并合并例如类别要求19学分不等于存在一门19学分课程
4. categories 使用扁平但清晰的名称（如“通识模块 / 思想政治理论课”）；每门具体课程必须归入最精确类别
5. 提取总学分、全部课程类别、专业核心课、专业选修课及大类公共课程缺少课程明细、无法确认归属或证据截断时写入 warnings，不得自行补造
6. 返回的 major 必须是目标专业所有 id 使用简短且唯一的英文数字组合`;
    const response = await fetch(provider.url, {
      method: "POST",
      signal: AbortSignal.timeout(120000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model:
          request.headers.get("x-openai-model") ||
          (provider.id === "openai" ? process.env.OPENAI_MODEL : undefined) ||
          provider.defaultModel,
        messages: [
          {
            role: "system",
            content: provider.supportsJsonSchema
              ? baseSystemPrompt
              : `${baseSystemPrompt}\n只返回合法 JSON，不要使用 Markdown输出必须严格符合以下 JSON Schema：\n${JSON.stringify(outputSchema.schema)}`,
          },
          {
            role: "user",
            content:
              type === "curriculum" && targetMajor
                ? `目标专业：${targetMajor}
推断所属学科大类：${selected.disciplineName || "未能自动定位，请根据目录证据判断"}
该专业在全文中匹配到 ${selected.occurrences} 处

【文档目录/开头证据】
${selected.outlineText.slice(0, 8_000)}

【所属学科大类培养方案证据】
${selected.disciplineText?.slice(0, 42_000) || "未定位到独立学科大类区段"}

【目标专业培养方案证据】
${selected.text.slice(0, 48_000)}`
                : selected.text,
          },
        ],
        response_format: provider.supportsJsonSchema
          ? {
              type: "json_schema",
              json_schema: { ...outputSchema, strict: true },
            }
          : { type: "json_object" },
      }),
    });
    if (!response.ok) throw new Error(`AI 服务返回 ${response.status}`);
    const result = await response.json();
    const content = result.choices?.[0]?.message?.content;
    if (!content) throw new Error("AI 未返回可用结果");
    let parsed = validateAIParseResult(type, JSON.parse(content));
    if (type === "curriculum" && targetMajor) {
      parsed.curriculum = cleanCurriculum(parsed.curriculum);
      parsed.warnings = [
        ...(parsed.warnings || []),
        ...(parsed.curriculum.warnings || []),
        ...(!selected.disciplineName
          ? ["未能从文档结构自动定位所属学科大类，请确认大类公共课程是否完整"]
          : []),
      ];
      const returnedMajor = String(parsed.curriculum?.major || "");
      const normalize = (value: string) =>
        value.replace(/专业|[\s（）()]/g, "").toLowerCase();
      if (
        !returnedMajor ||
        !normalize(returnedMajor).includes(normalize(targetMajor))
      ) {
        parsed.warnings = [
          ...(parsed.warnings || []),
          `AI 返回的专业“${returnedMajor || "未识别"}”与目标专业“${targetMajor}”不一致，请重点校对`,
        ];
      }
      if (!parsed.curriculum.courses?.length)
        return NextResponse.json(
          {
            error: `已定位“${targetMajor}”及“${selected.disciplineName || "未知学科大类"}”，但未从课程安排表提取到具体课程请确认 PDF 表格文字可以复制，或换用 DOCX/经过 OCR 的 PDF 后重试`,
          },
          { status: 422 },
        );
      parsed = validateAIParseResult(type, parsed);
    }
    return NextResponse.json(parsed);
  } catch (error) {
    if (error instanceof AIResultValidationError)
      return NextResponse.json({ error: error.message }, { status: 422 });
    console.error(
      "Parse request failed",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      { error: "服务器解析失败 请稍后重试或查看部署日志" },
      { status: 500 },
    );
  }
}
