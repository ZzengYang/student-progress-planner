import { afterEach, describe, expect, it } from "vitest";
import {
  isReasonableHeader,
  rejectDisallowedOrigin,
} from "./request-security";

const previousOrigins = process.env.ALLOWED_ORIGINS;

afterEach(() => {
  if (previousOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
  else process.env.ALLOWED_ORIGINS = previousOrigins;
});

describe("request security", () => {
  it("does not require an origin when no allowlist is configured", () => {
    delete process.env.ALLOWED_ORIGINS;
    expect(rejectDisallowedOrigin(new Request("https://example.com"))).toBeNull();
  });

  it("accepts a configured origin and ignores its trailing slash", () => {
    process.env.ALLOWED_ORIGINS = "https://app.example.com/";
    const request = new Request("https://api.example.com", {
      headers: { Origin: "https://app.example.com" },
    });
    expect(rejectDisallowedOrigin(request)).toBeNull();
  });

  it("rejects an untrusted origin", () => {
    process.env.ALLOWED_ORIGINS = "https://app.example.com";
    const request = new Request("https://api.example.com", {
      headers: { Origin: "https://evil.example.com" },
    });
    expect(rejectDisallowedOrigin(request)?.status).toBe(403);
  });

  it("limits oversized headers", () => {
    expect(isReasonableHeader("a".repeat(513), 512)).toBe(false);
    expect(isReasonableHeader("a".repeat(512), 512)).toBe(true);
  });
});
