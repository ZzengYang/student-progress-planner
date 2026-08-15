export type AIConnectionErrorCode =
  | "AUTH_FAILED"
  | "BALANCE_OR_QUOTA_EXHAUSTED"
  | "MODEL_UNAVAILABLE"
  | "PERMISSION_DENIED"
  | "RATE_LIMITED"
  | "REQUEST_REJECTED"
  | "UPSTREAM_UNAVAILABLE"
  | "DNS_FAILED"
  | "CONNECTION_TIMEOUT"
  | "CONNECTION_REFUSED"
  | "CONNECTION_RESET"
  | "TLS_FAILED"
  | "NETWORK_FAILED"
  | "UNKNOWN";

export type AIConnectionFailure = {
  code: AIConnectionErrorCode;
  error: string;
  suggestion: string;
  detail?: string;
};

function textFromUnknown(value: unknown): string {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  for (const candidate of [
    record.message,
    record.msg,
    record.detail,
    record.code,
  ]) {
    const text = textFromUnknown(candidate);
    if (text) return text;
  }
  return textFromUnknown(record.error);
}

function safeDetail(value: unknown) {
  const text = textFromUnknown(value)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\b(sk|key)-[a-z0-9_-]{8,}\b/gi, "$1-***")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, 240) : undefined;
}

function result(
  code: AIConnectionErrorCode,
  error: string,
  suggestion: string,
  detail?: string,
): AIConnectionFailure {
  return { code, error, suggestion, ...(detail ? { detail } : {}) };
}

export function classifyAIUpstreamError(
  status: number,
  payload: unknown,
): AIConnectionFailure {
  const detail = safeDetail(payload);
  const normalized = detail?.toLowerCase() || "";

  if (
    /insufficient[_ -]?(quota|balance|credit)|quota.*(exceed|exhaust)|billing|余额不足|额度不足|欠费/.test(
      normalized,
    )
  ) {
    return result(
      "BALANCE_OR_QUOTA_EXHAUSTED",
      "API 账户余额或调用额度不足",
      "请前往模型供应商控制台检查余额、免费额度和计费状态",
      detail,
    );
  }

  if (
    /model.*(not found|does not exist|unavailable|invalid|unknown)|unknown model|invalid model|模型.*(不存在|不可用|无效)/.test(
      normalized,
    )
  ) {
    return result(
      "MODEL_UNAVAILABLE",
      "所填模型不存在或当前账户无权使用",
      "请查看供应商最新模型列表并填写准确的模型名称",
      detail,
    );
  }

  if (status === 401) {
    return result(
      "AUTH_FAILED",
      "API Key 无效、已失效或不属于所选供应商",
      "请重新复制完整密钥，并确认模型供应商选择正确",
      detail,
    );
  }
  if (status === 403) {
    return result(
      "PERMISSION_DENIED",
      "API Key 没有访问该模型的权限",
      "请检查账户权限、地区限制和模型授权状态",
      detail,
    );
  }
  if (status === 404) {
    return result(
      "MODEL_UNAVAILABLE",
      "模型或供应商接口不存在",
      "请核对模型名称；若名称无误，请确认供应商接口是否已调整",
      detail,
    );
  }
  if (status === 429) {
    return result(
      "RATE_LIMITED",
      "模型供应商限制了本次请求频率",
      "请稍候重试，并检查账户的并发数与速率限制",
      detail,
    );
  }
  if (status >= 500) {
    return result(
      "UPSTREAM_UNAVAILABLE",
      "模型供应商服务暂时不可用",
      "请稍候重试，并查看供应商状态页是否发生故障",
      detail,
    );
  }
  if (status === 400 || status === 422) {
    return result(
      "REQUEST_REJECTED",
      "模型供应商拒绝了连接测试请求",
      "请检查模型名称、账户权限和供应商要求",
      detail,
    );
  }
  return result(
    "UNKNOWN",
    `模型供应商返回异常状态（HTTP ${status}）`,
    "请根据供应商返回信息检查配置，或稍后重试",
    detail,
  );
}

function errorChain(error: unknown) {
  const values: string[] = [];
  let current = error;
  const visited = new Set<unknown>();
  while (current && !visited.has(current) && values.length < 5) {
    visited.add(current);
    if (typeof current === "string") {
      values.push(current);
      break;
    }
    if (typeof current !== "object") break;
    const record = current as Record<string, unknown>;
    for (const key of ["name", "code", "message", "errno", "syscall"]) {
      if (typeof record[key] === "string") values.push(record[key] as string);
    }
    current = record.cause;
  }
  return values.join(" ").toLowerCase();
}

export function classifyAINetworkError(error: unknown): AIConnectionFailure {
  const chain = errorChain(error);
  if (/timeout|timedout|etimedout|und_err_connect_timeout/.test(chain)) {
    return result(
      "CONNECTION_TIMEOUT",
      "连接模型供应商超时",
      "请检查当前运行环境的网络或代理设置，并稍后重试",
    );
  }
  if (/enotfound|eai_again|getaddrinfo|dns/.test(chain)) {
    return result(
      "DNS_FAILED",
      "无法解析模型供应商的域名（DNS 失败）",
      "请检查 DNS、网络代理，或确认运行环境允许访问外网",
    );
  }
  if (/econnrefused|connection refused/.test(chain)) {
    return result(
      "CONNECTION_REFUSED",
      "模型供应商拒绝了网络连接",
      "请检查代理、防火墙及供应商接口可用性",
    );
  }
  if (/econnreset|socket hang up|und_err_socket/.test(chain)) {
    return result(
      "CONNECTION_RESET",
      "连接模型供应商时网络中断",
      "请检查网络稳定性或代理设置，然后重试",
    );
  }
  if (
    /certificate|cert_|self_signed|unable_to_verify|tls|ssl|err_tls/.test(chain)
  ) {
    return result(
      "TLS_FAILED",
      "与模型供应商建立安全连接失败（TLS/证书错误）",
      "请检查系统时间、代理证书和 HTTPS 检查软件",
    );
  }
  return result(
    "NETWORK_FAILED",
    "当前运行环境无法连接模型供应商",
    "请确认服务端可以访问外网；若使用远程预览，请检查其网络权限",
  );
}
