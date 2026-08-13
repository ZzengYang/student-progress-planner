<div align="center">

# 学业航线

### Graduation Planner

面向大学生的本地优先学业规划工具<br>
把培养方案、成绩单、课程进度与学期计划整理成一条清晰的学业路径

[![MIT License](https://img.shields.io/badge/license-MIT-2f4b91.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16.3-000000?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![CI](https://github.com/ZzengYang/student-progress-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/ZzengYang/student-progress-planner/actions/workflows/ci.yml)

[核心功能](#核心功能) · [快速开始](#快速开始) · [数据与隐私](#数据与隐私) · [参与贡献](#参与贡献)

</div>

> [!IMPORTANT]
> 学业航线是学生个人规划工具，不是学校官方教务系统。AI 识别、课程匹配、成绩计算与毕业进度均需由用户依据本校最新文件人工核对。

## 为什么做这个项目

培养方案、成绩单和学期安排通常分散在不同文件中，学生需要反复查表，才能回答几个看似简单的问题：已经完成多少学分、还有哪些类别未完成、下学期应当安排什么课程，以及推免材料中的核心课成绩应如何计算。

学业航线把这些信息放进同一个由学生自己维护的工作区：AI 可以协助提取文件内容，但不会替用户作出最终判断；确认后的数据保存在当前浏览器中，并可随时导出备份。

## 使用方式

```mermaid
flowchart LR
    A["上传培养方案或成绩单"] --> B["提取文件文字"]
    B --> C["AI 生成结构化建议"]
    C --> D["用户核对与修正"]
    D --> E["写入本地学业数据"]
    E --> F["查看进度与规划学期"]
```

1. 填写学校、年级和修读专业等基本信息
2. 连接 OpenAI、DeepSeek 或 Kimi，使用自己的 API Key
3. 上传培养方案，由 AI 提取课程类别、学分要求和具体课程
4. 在写入前逐项确认，也可以手动新增、删除或修正信息
5. 上传成绩单，将已修课程匹配到培养方案并确认课程状态
6. 在进度看板、课程管理和学期规划中持续维护自己的学业路径

推免综测使用独立的成绩单数据，不会改动毕业进度与课程管理中的数据。

## 核心功能

| 栏目 | 主要能力 |
| --- | --- |
| 进度看板 | 汇总已通过、在修、已规划与未修学分，展示各课程类别完成情况 |
| 课程管理 | 维护课程列表和课程类别，导入并核对培养方案与成绩单 |
| 学期规划 | 为计划修读课程指定学期，统计单学期总学分并提示负担 |
| 推免综测 | 选择核心课程，按 GPA 或百分制加权平均计算成绩；自定义综测指标与权重 |
| AI 与数据 | 连接模型供应商，导出或恢复本地备份，管理本地数据 |

### 培养方案与成绩单

- 支持文字型 PDF 和 DOCX；扫描型文件的识别结果可能不完整
- 培养方案解析结果分为课程类别与具体课程两步确认
- 成绩单课程可严格匹配培养方案课程，也可由用户选择计入方式
- AI 返回内容经过运行时结构校验，校验失败时不会直接写入本地数据
- 所有解析与匹配结果都保留人工确认入口

### 课程进度与学期规划

- 总学分进度与课程类别进度使用同一份课程数据
- 课程状态包括已通过、在修、计划修读、未修和未通过
- 计划修读课程必须指定学期
- 学期规划只判断每学期计划课程与总学分，并依据用户设置的提醒线提示负担

### 推免核心课与综测计算

- 可从成绩单提取课程名称、类别、学分、最终成绩和学分绩点
- 由用户勾选哪些课程计入核心课成绩
- 支持平均学分绩点 GPA 和百分制加权平均两种口径
- 等级制或合格制课程需要人工换算或二次确认后才能计入
- 综测指标名称、分数、权重和数量均可维护，权重合计必须为 100%

> 推免规则因学校、学院、专业和年份而异。本功能只提供计算与记录能力，不判断用户是否具备推免资格。

## 设计原则

- **只服务学生个人**：不提供校方管理后台、审核流或学生排名
- **本地优先**：确认后的学业数据默认保存在当前站点对应的浏览器 IndexedDB 中
- **AI 建议、人工决定**：AI 只负责辅助提取，任何结果都应在写入前核对
- **自带密钥**：用户可以自行选择模型供应商并使用自己的 API Key
- **模块相互隔离**：毕业进度与推免计算分别保存，避免互相覆盖
- **可备份恢复**：支持导出 JSON，并在导入时校验数据结构与版本

## 数据与隐私

- 培养方案、课程状态、学期规划和推免计算数据保存在当前浏览器的 IndexedDB 中
- 原始上传文件不会写入应用数据库或 JSON 备份
- 使用 AI 解析时，服务端会提取文件文字，并将必要文本和用户提供的 API Key 转发至所选模型供应商
- API Key 只保存在当前浏览器会话，不写入 IndexedDB、备份文件或应用日志
- 清除站点数据、使用无痕模式、更换域名或更换设备，都可能使原有数据不可见
- 应用更新不会主动清空本地数据；数据结构升级通过版本迁移处理，无法安全迁移时会暂停自动保存以避免覆盖

请定期导出备份。完整说明见 [PRIVACY.md](./PRIVACY.md)。

## 技术结构

```text
浏览器
├─ Next.js / React 用户界面
├─ IndexedDB 本地数据
└─ Session Storage 中的临时 API Key
        │
        ▼
Next.js 服务端接口
├─ 文件大小、来源与频率限制
├─ PDF / DOCX 文字提取
├─ AI 请求转发
└─ AI 返回结构校验
        │
        ▼
用户选择的模型供应商
```

主要技术：Next.js 16、React 19、TypeScript、Zod、IndexedDB、pdf-parse、Mammoth 和 Vitest。

## 快速开始

需要 Node.js 20.9 或更高版本，以及 pnpm 10.28。

```bash
git clone https://github.com/ZzengYang/student-progress-planner.git
cd student-progress-planner
corepack enable
pnpm install --frozen-lockfile
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env.local
pnpm dev
```

macOS / Linux：

```bash
cp .env.example .env.local
pnpm dev
```

打开 <http://localhost:3000>。默认不需要服务端 API Key，用户可在应用的「AI 与数据」页面连接自己的模型服务。

## 开发与验证

```bash
pnpm dev
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
```

项目目录：

```text
app/          Next.js 页面与服务端接口
components/   业务界面组件
lib/          数据结构、存储、迁移、解析校验与计算逻辑
public/       静态资源
.github/      CI、Dependabot 与协作模板
```

<details>
<summary><strong>环境变量</strong></summary>

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OPENAI_API_KEY` | 空 | 可选的服务端 OpenAI Key，仅在明确开启服务端 Key 时使用 |
| `OPENAI_MODEL` | `gpt-4.1-mini` | 服务端 OpenAI 默认模型 |
| `ALLOW_SERVER_AI_KEY` | `false` | 是否允许解析接口使用服务端 Key；建议保持关闭并由用户在页面中填写自己的 Key |
| `PARSE_RATE_LIMIT` | `12` | 单 IP 每小时文件解析请求数 |
| `PARSE_KEY_RATE_LIMIT` | `30` | 同一 API Key 指纹每小时解析请求数 |
| `AI_TEST_RATE_LIMIT` | `20` | 单 IP 每小时 AI 连接测试次数 |

</details>

## 参与贡献

欢迎报告问题、讨论需求和提交改进。开始前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)；发现安全问题时，请遵循 [SECURITY.md](./SECURITY.md)，不要在公开 Issue 中披露敏感细节。

提交代码前至少运行：

```bash
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
```

请勿把真实成绩单、培养方案、API Key、备份文件或其他个人数据提交到仓库、Issue 或 Pull Request。

## 项目状态

当前版本是面向个人使用的 MVP 测试版，尚未承诺数据格式长期兼容、在线服务持续可用或计算结果具有官方效力。欢迎通过 [GitHub Issues](https://github.com/ZzengYang/student-progress-planner/issues) 提交问题和建议。

## 开源许可

本项目采用 [MIT License](./LICENSE)。你可以在许可证条款范围内使用、复制、修改和分发本项目。
