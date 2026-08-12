import { NextResponse } from "next/server";
import { getProvider } from "@/lib/ai-providers";
import { checkRateLimit, clientAddress } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(
      `ai-test:${clientAddress(request)}`,
      Number(process.env.AI_TEST_RATE_LIMIT || 20),
      60 * 60 * 1000,
    );
    if (!rate.allowed)
      return NextResponse.json(
        { error: "连接测试过于频繁，请稍后再试。" },
        { status: 429, headers: { "Retry-After": String(rate.retryAfter) } },
      );
    const key = request.headers.get("x-openai-key");
    if (!key)
      return NextResponse.json({ error: "请输入 API Key" }, { status: 400 });
    const provider = getProvider(request.headers.get("x-ai-provider"));
    const body = await request.json();
    const model = body.model || provider.defaultModel;
    const response = await fetch(provider.url, {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with OK only." }],
        max_tokens: 3,
      }),
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      const reason = detail?.error?.message || `AI 服务返回 ${response.status}`;
      return NextResponse.json({ error: reason }, { status: response.status });
    }
    return NextResponse.json({ ok: true, model, provider: provider.id });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "无法连接 AI 服务" },
      { status: 500 },
    );
  }
}
