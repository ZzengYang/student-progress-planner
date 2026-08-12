# 学业航线（测试版）

面向大学生个人使用的培养方案进度、学期规划与推免综测计算工具。无需账号，确认后的业务数据默认保存在当前浏览器 IndexedDB 中。

## 本地运行

需要 Node.js 20+ 和 pnpm。

```bash
pnpm install
copy .env.example .env.local
pnpm dev
```

打开 `http://localhost:3000`。

不配置服务端 API Key 也可以运行。用户可在应用的「数据设置 → AI 接入」中选择 OpenAI、DeepSeek 或 Kimi，并填写自己的 API Key；密钥只保存在当前浏览器会话中。

## 数据与隐私

- 培养方案、课程状态、推免计算数据等确认后的业务数据保存在当前浏览器 IndexedDB。
- 原始文件不会写入本地数据库或备份。
- 使用 AI 解析时，服务端会提取文件文字，并将文字和用户提供的 API Key 转发至所选模型供应商。
- API Key 不写入 IndexedDB、备份文件或日志。
- 清除浏览器数据、使用无痕模式或更换设备可能导致本地数据丢失，请使用「数据设置」定期导出备份。
- 本项目为个人测试工具，AI 识别及计算结果必须由用户人工核对，不构成学校官方认定。

## 部署到 Vercel

项目包含 `/api/parse` 等服务端接口，不能作为纯静态网站部署。Vercel 可直接运行当前 Next.js 项目。

1. 在项目目录初始化 Git：

   ```bash
   git init
   git add .
   git commit -m "Initial beta release"
   ```

2. 在 GitHub 创建一个空的私人仓库，不要添加 README 或 `.gitignore`。
3. 按 GitHub 页面给出的命令关联并推送：

   ```bash
   git branch -M main
   git remote add origin https://github.com/YOUR_NAME/YOUR_REPOSITORY.git
   git push -u origin main
   ```

4. 登录 [Vercel](https://vercel.com)，选择 **Add New → Project**，导入该私人仓库。
5. Framework Preset 保持 **Next.js**，Build Command 和 Output Directory 使用默认值。
6. 不建议配置你自己的 `OPENAI_API_KEY`，让每位测试者在网页中填写自己的密钥，避免共用额度。
7. 可选环境变量：

   | 变量                 | 默认值 | 用途                                   |
   | -------------------- | -----: | -------------------------------------- |
   | `PARSE_RATE_LIMIT`   |   `12` | 单个客户端每小时允许的文件解析请求数   |
   | `AI_TEST_RATE_LIMIT` |   `20` | 单个客户端每小时允许的 AI 连接测试次数 |

8. 点击 **Deploy**。完成后将 `*.vercel.app` 测试地址发给朋友。

Vercel 的普通部署地址是公开可访问的。GitHub 私人仓库只能保护源代码，不能限制谁访问网址。如需严格限定测试者，需使用 Vercel 的部署保护能力或另行增加应用密码。

## 更新测试站点

修改代码并验证后：

```bash
pnpm test
pnpm build
git add .
git commit -m "Describe the change"
git push
```

Vercel 会自动构建并更新部署。建议先使用 Preview Deployment 测试，再合并到 `main` 对应的生产部署。

## 上线前检查

```bash
pnpm test
pnpm build
```

提交前确认：

- `.env.local`、`.vercel`、`node_modules` 和 `.next` 没有进入 Git。
- 仓库中不存在真实 API Key、成绩单、培养方案或备份文件。
- 已实际测试 PDF 解析、数据备份和恢复。
- 测试者已知晓数据仅存本地以及 AI 解析会向模型供应商发送提取文本。

当前内存限流适合小范围朋友试用；无服务器实例之间不共享计数。若将来公开推广，应替换为 Redis/KV 等集中式限流。
