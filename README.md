# 学业航线

面向大学生个人使用的培养方案进度、学期规划与推免综测计算工具

> 当前仍处于测试阶段，AI 识别、课程匹配和成绩计算结果必须由用户人工核对，本项目不代表任何学校或教务部门的官方认定

在线体验：[student-progress-planner-phi.vercel.app](https://student-progress-planner-phi.vercel.app/)

## 功能

- 上传并核对培养方案，维护课程类别、学分要求和具体课程
- 上传成绩单，匹配已修课程并同步毕业进度
- 查看总学分与各课程类别完成情况
- 规划每学期课程与学分负担
- 按 GPA 或百分制加权平均计算核心课成绩
- 自定义指标、分数和权重，计算推免综测成绩
- 自行选择 OpenAI、DeepSeek 或 Kimi，并使用自己的 API Key
- 导出和恢复本地 JSON 备份

## 数据与隐私

- 确认后的培养方案、课程状态、学期规划和推免计算数据保存在当前站点对应的浏览器 IndexedDB 中
- 原始上传文件不会写入应用数据库或 JSON 备份
- 使用 AI 解析时，服务端会提取文件文字，并将必要文本和用户提供的 API Key 转发至所选模型供应商
- API Key 只保存在当前浏览器会话，不写入 IndexedDB、备份文件或应用日志
- 清除站点数据、使用无痕模式、更换域名或更换设备都可能使本机数据不可见，请定期导出备份

完整说明见 [PRIVACY.md](./PRIVACY.md)

## 本地运行

需要 Node.js 20.9 或更高版本，以及 pnpm 10.28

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

打开 <http://localhost:3000>

默认不需要服务端 API Key，用户可在应用的「AI 与数据」页面连接自己的模型服务

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OPENAI_API_KEY` | 空 | 可选的服务端 OpenAI Key，仅在明确开启服务端 Key 时使用 |
| `OPENAI_MODEL` | `gpt-4.1-mini` | 服务端 OpenAI 默认模型 |
| `ALLOW_SERVER_AI_KEY` | `false` | 是否允许解析接口使用服务端 Key，公开部署建议保持关闭 |
| `PARSE_RATE_LIMIT` | `12` | 单 IP 每小时文件解析请求数 |
| `PARSE_KEY_RATE_LIMIT` | `30` | 同一 API Key 指纹每小时解析请求数 |
| `AI_TEST_RATE_LIMIT` | `20` | 单 IP 每小时 AI 连接测试次数 |
| `ALLOWED_ORIGINS` | 空 | 逗号分隔的可信网页来源，例如生产站点 URL；为空时不启用来源白名单 |
| `UPSTASH_REDIS_REST_URL` | 空 | 可选的 Upstash Redis REST 地址，用于跨实例共享限流 |
| `UPSTASH_REDIS_REST_TOKEN` | 空 | 可选的 Upstash Redis REST Token，只配置一个变量不会启用集中限流 |

公开部署建议将 `ALLOWED_ORIGINS` 设置为正式域名，例如：

```dotenv
ALLOWED_ORIGINS=https://student-progress-planner-phi.vercel.app
```

## 常用命令

```bash
pnpm dev
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
```

## 部署到 Vercel

本项目包含 `/api/parse` 和 `/api/ai/test` 服务端接口，不能按纯静态站点部署

1. 在 Vercel 导入 GitHub 仓库
2. Framework Preset 选择 Next.js
3. Root Directory、Build Command 和 Output Directory 保持默认
4. 配置上述生产环境变量
5. 先使用 Preview Deployment 验证，再提升为 Production

公开部署前请确认没有把真实 API Key、成绩单、培养方案或用户备份提交到 Git。生产环境建议同时配置两项 Upstash 变量以启用跨实例共享限流；未配置或服务暂时不可用时会回退到进程内限流，而无服务器实例之间不会共享该回退计数

## 项目结构

```text
app/          Next.js 页面与服务端接口
components/   业务界面组件
lib/          数据结构、存储、解析校验与计算逻辑
public/       静态资源
.github/      CI、Dependabot 与协作模板
```

## 参与贡献

欢迎提交问题和改进。开始前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 和 [SECURITY.md](./SECURITY.md)

提交代码前至少运行：

```bash
pnpm typecheck
pnpm test
pnpm build
```

仓库维护者还应在 GitHub 设置中启用：

- Private vulnerability reporting
- `main` 分支保护与合并前 CI 必须通过
- Dependabot security updates

## 发布状态

当前版本为个人 MVP 测试版，尚未承诺数据格式长期兼容、服务可用性或计算结果的官方效力

## 开源许可

本项目采用 [MIT License](./LICENSE)
