import type { Metadata } from "next";
import "./globals.css";
import "./ai-settings.css";
import "./parse-review.css";
import "./course-editor.css";
import "./recommendation.css";

export const metadata: Metadata = {
  title: "学业航线",
  description: "大学生培养方案进度、学期规划与推免综测计算工具（测试版）",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
