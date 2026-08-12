export async function readJsonResponse(response: Response) {
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(
      response.ok
        ? "服务器返回了空结果，请稍后重试。"
        : `服务器解析失败（HTTP ${response.status}），请稍后重试或查看部署日志。`,
    );
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error(
      response.ok
        ? "服务器返回了无法识别的结果，请稍后重试。"
        : `服务器解析失败（HTTP ${response.status}），请稍后重试或查看部署日志。`,
    );
  }
}
