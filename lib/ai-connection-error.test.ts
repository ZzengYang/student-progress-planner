import { describe, expect, it } from "vitest";
import {
  classifyAINetworkError,
  classifyAIUpstreamError,
} from "./ai-connection-error";

describe("AI connection error classification", () => {
  it("recognizes invalid API keys", () => {
    expect(
      classifyAIUpstreamError(401, { error: { message: "invalid api key" } })
        .code,
    ).toBe("AUTH_FAILED");
  });

  it("recognizes exhausted balances before generic rate limits", () => {
    expect(
      classifyAIUpstreamError(429, {
        error: { message: "Insufficient balance" },
      }).code,
    ).toBe("BALANCE_OR_QUOTA_EXHAUSTED");
  });

  it("recognizes unavailable models", () => {
    expect(
      classifyAIUpstreamError(400, {
        error: { message: "The model does not exist" },
      }).code,
    ).toBe("MODEL_UNAVAILABLE");
  });

  it("redacts API-key-like values from provider details", () => {
    expect(
      classifyAIUpstreamError(400, {
        error: { message: "bad key sk-secretvalue123456" },
      }).detail,
    ).toContain("sk-***");
  });

  it.each([
    ["ENOTFOUND", "DNS_FAILED"],
    ["UND_ERR_CONNECT_TIMEOUT", "CONNECTION_TIMEOUT"],
    ["ECONNREFUSED", "CONNECTION_REFUSED"],
    ["ECONNRESET", "CONNECTION_RESET"],
    ["SELF_SIGNED_CERT_IN_CHAIN", "TLS_FAILED"],
  ])("recognizes network cause %s", (causeCode, expected) => {
    const error = new TypeError("fetch failed", {
      cause: Object.assign(new Error("network failure"), { code: causeCode }),
    });
    expect(classifyAINetworkError(error).code).toBe(expected);
  });
});
