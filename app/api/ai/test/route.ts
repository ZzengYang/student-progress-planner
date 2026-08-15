import { NextResponse } from "next/server";
import { getProvider } from "@/lib/ai-providers";
import {
  classifyAINetworkError,
  classifyAIUpstreamError,
} from "@/lib/ai-connection-error";
import { checkRateLimit, clientAddress } from "@/lib/rate-limit";
import {
  isReasonableHeader,
  rejectDisallowedOrigin,
} from "@/lib/request-security";

export async function POST(request: Request) {
  try {
    const originError = rejectDisallowedOrigin(request);
    if (originError) return originError;
    if (!isReasonableHeader(request.headers.get("x-openai-key"), 512))
      return NextResponse.json({ error: "API Key 格式无效" }, { status: 400 });
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > 8_192)
      return NextResponse.json({ error: "请求内容过大" }, { status: 413 });
    const rate = await checkRateLimit(
      `ai-test:${clientAddress(request)}`,
      Number(process.env.AI_TEST_RATE_LIMIT || 20),
      60 * 60 * 1000,
    );
    if (!rate.allowed)
      return NextResponse.json(
        { error: "连接测试过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(rate.retryAfter) } },
      );
    const key = request.headers.get("x-openai-key");
    if (!key)
      return NextResponse.json({ error: "请输入 API Key" }, { status: 400 });
    const provider = getProvider(request.headers.get("x-ai-provider"));
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json({ error: "请求内容格式无效" }, { status: 400 });
    const model = String(
      (body as Record<string, unknown>).model || provider.defaultModel,
    ).trim();
    if (!model || model.length > 200)
      return NextResponse.json({ error: "模型名称格式无效" }, { status: 400 });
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
      const contentType = response.headers.get("content-type") || "";
      const detail = contentType.includes("application/json")
        ? await response.json().catch(() => null)
        : await response.text().catch(() => "");
      const failure = classifyAIUpstreamError(response.status, detail);
      return NextResponse.json(failure, { status: response.status });
    }
    return NextResponse.json({ ok: true, model, provider: provider.id });
  } catch (error) {
    const failure = classifyAINetworkError(error);
    console.error("AI connection test failed", {
      code: failure.code,
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(failure, {
      status: failure.code === "CONNECTION_TIMEOUT" ? 504 : 502,
    });
  }
}
