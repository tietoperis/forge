import { describe, expect, it } from "vitest";
import { LIMIT_PATTERNS, classifyFailure, isLimitMessage, resetsAtFromText } from "../src/index.ts";

describe("known limit messages", () => {
  it.each([
    ["You've hit your session limit · resets 3pm (Europe/Helsinki)", "session limit"],
    ["You’ve hit your session limit", "session limit"],
    ["You've hit your weekly limit · resets Mon 9am", "weekly or model limit"],
    ["You've hit your Opus limit", "weekly or model limit"],
    ["Claude AI usage limit reached|1764243600", "usage limit reached"],
    ["5-hour limit reached ∙ resets 4pm", "5-hour limit"],
    ["API Error: Rate limit exceeded", "rate limit"],
    ["rate_limit_error: too many requests", "rate limit"],
    ["Request failed with status 429", "HTTP 429"],
  ])("%j is a limit (%s)", (text, name) => {
    expect(isLimitMessage(text)).toBe(true);
    expect(LIMIT_PATTERNS.find((p) => p.pattern.test(text))?.name).toBe(name);
    expect(classifyFailure({ texts: [text] }).failure).toBe("rate_limited");
  });

  it("covers every pattern with a test case above", () => {
    expect(LIMIT_PATTERNS.map((p) => p.name)).toEqual([
      "session limit", "weekly or model limit", "usage limit reached", "5-hour limit", "rate limit", "HTTP 429",
    ]);
  });

  it.each(["TypeError: x is undefined", "Tests failed: 3 of 10", "limit the output to 10 lines", "API Error: 529 overloaded"])(
    "%j is not a limit",
    (text) => {
      expect(isLimitMessage(text)).toBe(false);
    },
  );

  it("reads the reset time from the usage-limit message", () => {
    expect(resetsAtFromText("Claude AI usage limit reached|1764243600")).toBe("2025-11-27T11:40:00.000Z");
    expect(classifyFailure({ texts: ["Claude AI usage limit reached|1764243600"] })).toEqual({
      failure: "rate_limited",
      resetsAt: "2025-11-27T11:40:00.000Z",
    });
    expect(resetsAtFromText("You've hit your session limit")).toBeUndefined();
  });
});

describe("structured signals come first", () => {
  it("a rejected rate_limit_event is a limit with its reset time", () => {
    expect(classifyFailure({ limitEvent: { status: "rejected", resetsAt: 1764243600 }, texts: ["something else"] })).toEqual({
      failure: "rate_limited",
      resetsAt: "2025-11-27T11:40:00.000Z",
    });
  });

  it("an allowed or warning rate_limit_event is not a limit", () => {
    expect(classifyFailure({ limitEvent: { status: "allowed_warning" }, texts: ["boom"] }).failure).toBe("agent_error");
  });

  it("assistant error rate_limit and HTTP 429 are limits", () => {
    expect(classifyFailure({ assistantError: "rate_limit", texts: [] }).failure).toBe("rate_limited");
    expect(classifyFailure({ apiErrorStatus: 429, texts: [] }).failure).toBe("rate_limited");
  });

  it("a structured non-limit error wins over a limit-looking text", () => {
    expect(classifyFailure({ assistantError: "overloaded", texts: ["rate limit"] }).failure).toBe("environment");
  });
});

describe("other failures", () => {
  it.each(["overloaded", "server_error", "authentication_failed", "billing_error", "oauth_org_not_allowed"])(
    "assistant error %s is environment",
    (error) => {
      expect(classifyFailure({ assistantError: error, texts: [] }).failure).toBe("environment");
    },
  );

  it("overload and 5xx are environment, not limits", () => {
    expect(classifyFailure({ apiErrorStatus: 529, texts: [] }).failure).toBe("environment");
    expect(classifyFailure({ texts: ["API Error: 529 overloaded"] }).failure).toBe("environment");
    expect(classifyFailure({ texts: ["spawn claude ENOENT"] }).failure).toBe("environment");
  });

  it("maps result subtypes", () => {
    expect(classifyFailure({ resultSubtype: "error_max_turns", texts: [] }).failure).toBe("max_turns");
    expect(classifyFailure({ resultSubtype: "error_max_structured_output_retries", texts: [] }).failure).toBe("invalid_output");
    expect(classifyFailure({ resultSubtype: "error_during_execution", texts: ["boom"] }).failure).toBe("agent_error");
  });
});
